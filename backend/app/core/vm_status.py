import asyncio
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Set
from sqlalchemy.orm import Session
from proxmoxer import ProxmoxAPI

from app.database import SessionLocal
from app.database.models import Environment, EnvironmentStatus
from app.core.redis_client import RedisCache
from app.config import settings

logger = logging.getLogger(__name__)

class VMStatusWorker:
    """Background worker that efficiently polls Proxmox for VM statuses"""
    
    def __init__(self):
        self.proxmox = None
        self.running = False
        self._init_proxmox()
    
    def _init_proxmox(self):
        """Initialize Proxmox connection"""
        try:
            self.proxmox = ProxmoxAPI(
                settings.PVE_HOST,
                user=settings.PVE_USER,
                password=settings.PVE_PASSWORD.get_secret_value(),
                verify_ssl=False
            )
            logger.info("Proxmox connection initialized")
        except Exception as e:
            logger.error(f"Failed to connect to Proxmox: {e}")
            raise
    
    def _get_all_active_vms(self, db: Session) -> List[Environment]:
        """Get all VMs that need status checking"""
        # Only get VMs that have been accessed in the last hour
        # This prevents checking VMs for inactive students
        one_hour_ago = datetime.utcnow().replace(second=0, microsecond=0) - timedelta(hours=1)
        return db.query(Environment).filter(
            Environment.last_accessed >= one_hour_ago,
            Environment.status != EnvironmentStatus.DELETED
        ).all()
    
    def _batch_get_vm_statuses(self, vmids_by_node: Dict[str, Set[int]]) -> Dict[int, dict]:
        """Fetch VM statuses from Proxmox in batches by node"""
        all_statuses = {}
        
        for node_name, vmids in vmids_by_node.items():
            try:
                # Get all VMs on this node in one call
                node = self.proxmox.nodes(node_name)
                
                # Get all QEMU VMs
                qemu_vms = node.qemu.get()
                for vm in qemu_vms:
                    if vm['vmid'] in vmids:
                        all_statuses[vm['vmid']] = {
                            'status': vm['status'],
                            'type': 'qemu',
                            'node': node_name,
                            'name': vm.get('name', ''),
                            'uptime': vm.get('uptime', 0)
                        }
                
                # Get all LXC containers
                lxc_vms = node.lxc.get()
                for vm in lxc_vms:
                    if vm['vmid'] in vmids:
                        all_statuses[vm['vmid']] = {
                            'status': vm['status'],
                            'type': 'lxc',
                            'node': node_name,
                            'name': vm.get('name', ''),
                            'uptime': vm.get('uptime', 0)
                        }
                        
            except Exception as e:
                logger.error(f"Error fetching VMs from node {node_name}: {e}")
                
        return all_statuses
    
    def _map_proxmox_status(self, status: str) -> EnvironmentStatus:
        """Convert Proxmox status to our enum"""
        mapping = {
            'running': EnvironmentStatus.STARTED,
            'stopped': EnvironmentStatus.STOPPED,
            'paused': EnvironmentStatus.STOPPED,
        }
        return mapping.get(status, EnvironmentStatus.UNDEFINED)
    
    async def check_all_vm_statuses(self):
        """Main worker loop - checks all VM statuses efficiently"""
        db = SessionLocal()
        try:
            # Get all active VMs
            environments = self._get_all_active_vms(db)
            
            if not environments:
                logger.debug("No active VMs to check")
                return
            
            # Group VMs by node for efficient batch queries
            vmids_by_node = {}
            env_by_vmid = {}
            
            for env in environments:
                if env.node:
                    if env.node not in vmids_by_node:
                        vmids_by_node[env.node] = set()
                    vmids_by_node[env.node].add(env.vmid)
                    env_by_vmid[env.vmid] = env
            
            # Batch fetch all VM statuses
            logger.info(f"Checking status for {len(environments)} VMs across {len(vmids_by_node)} nodes")
            vm_statuses = self._batch_get_vm_statuses(vmids_by_node)
            
            # Update database and publish changes
            updates_to_publish = []
            
            for vmid, status_info in vm_statuses.items():
                env = env_by_vmid.get(vmid)
                if not env:
                    continue
                
                new_status = self._map_proxmox_status(status_info['status'])
                
                # Only update if status changed
                if env.status != new_status:
                    logger.info(f"VM {vmid} status changed: {env.status} -> {new_status}")
                    env.status = new_status
                    
                    # Prepare update for publishing
                    updates_to_publish.append({
                        'environment_id': env.id,
                        'student_id': env.student_id,
                        'course_id': env.course_id,
                        'status': new_status,
                        'vm_info': status_info
                    })
                
                # Cache the status for quick access
                cache_key = f"vm:status:{env.id}"
                RedisCache.set(cache_key, {
                    'status': new_status,
                    'vm_info': status_info,
                    'last_check': datetime.utcnow().isoformat()
                }, expire=60)  # Cache for 1 minute
            
            # Commit all database changes in one transaction
            db.commit()
            
            # Publish updates to Redis for WebSocket distribution
            for update in updates_to_publish:
                # Publish to student-specific channel
                RedisCache.publish(f"vm:updates:{update['student_id']}", update)
                # Also publish to course channel for instructor monitoring
                RedisCache.publish(f"course:updates:{update['course_id']}", update)
            
            logger.info(f"Status check complete. Published {len(updates_to_publish)} updates")
            
        except Exception as e:
            logger.error(f"Error in status check: {e}")
            db.rollback()
        finally:
            db.close()
    
    async def run(self):
        """Run the worker loop"""
        self.running = True
        logger.info("VM Status Worker started")
        
        while self.running:
            try:
                await self.check_all_vm_statuses()
                # Wait 30 seconds before next check
                await asyncio.sleep(30)
            except Exception as e:
                logger.error(f"Worker error: {e}")
                await asyncio.sleep(5)  # Short delay on error
    
    def stop(self):
        """Stop the worker"""
        self.running = False
        logger.info("VM Status Worker stopped")

# Initialize and run the worker
if __name__ == "__main__":
    import asyncio
    from datetime import timedelta
    
    logging.basicConfig(level=logging.INFO)
    worker = VMStatusWorker()
    
    try:
        asyncio.run(worker.run())
    except KeyboardInterrupt:
        worker.stop()