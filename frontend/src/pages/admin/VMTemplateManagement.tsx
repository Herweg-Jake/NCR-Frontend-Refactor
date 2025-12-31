import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminService, VMTemplateConfig } from '@/services/api/admin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/common/Modal/Modal';
import {
  Server,
  Plus,
  Edit2,
  Trash2,
  HardDrive,
  Cpu,
  MemoryStick,
  Search,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileCode,
  Box,
} from 'lucide-react';

interface TemplateFormData {
  name: string;
  description: string;
  template_vmid: number;
  node: string;
  type: 'qemu' | 'lxc';
  default_cores: number;
  default_memory: number;
  default_disk_size: number;
  startup_script: string;
  is_active: boolean;
}

const initialFormData: TemplateFormData = {
  name: '',
  description: '',
  template_vmid: 0,
  node: '',
  type: 'qemu',
  default_cores: 2,
  default_memory: 2048,
  default_disk_size: 32,
  startup_script: '',
  is_active: true,
};

export const VMTemplateManagement: React.FC = () => {
  const queryClient = useQueryClient();

  // State
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<VMTemplateConfig | null>(null);
  const [formData, setFormData] = useState<TemplateFormData>(initialFormData);
  const [selectedNode, setSelectedNode] = useState<string>('');

  // Fetch template configurations
  const { data: templates, isLoading: templatesLoading } = useQuery({
    queryKey: ['vm-template-configs'],
    queryFn: () => adminService.getVMTemplateConfigs(),
  });

  // Fetch Proxmox nodes
  const { data: nodes } = useQuery({
    queryKey: ['proxmox-nodes'],
    queryFn: () => adminService.getNodes(),
  });

  // Fetch Proxmox templates for selected node
  const { data: proxmoxTemplates } = useQuery({
    queryKey: ['proxmox-templates', selectedNode],
    queryFn: () => adminService.getTemplates(selectedNode),
    enabled: !!selectedNode,
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: Omit<VMTemplateConfig, 'id'>) => adminService.createVMTemplateConfig(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-template-configs'] });
      setIsCreateModalOpen(false);
      setFormData(initialFormData);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<VMTemplateConfig> }) =>
      adminService.updateVMTemplateConfig(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-template-configs'] });
      setIsEditModalOpen(false);
      setSelectedTemplate(null);
      setFormData(initialFormData);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminService.deleteVMTemplateConfig(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-template-configs'] });
      setIsDeleteModalOpen(false);
      setSelectedTemplate(null);
    },
  });

  // Filter templates by search
  const filteredTemplates = useMemo(() => {
    if (!templates) return [];
    const search = searchTerm.toLowerCase();
    return templates.filter(t =>
      t.name.toLowerCase().includes(search) ||
      t.description?.toLowerCase().includes(search) ||
      t.node.toLowerCase().includes(search)
    );
  }, [templates, searchTerm]);

  // Handle form input change
  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : type === 'number' ? Number(value) : value,
    }));

    // Update selected node when node changes
    if (name === 'node') {
      setSelectedNode(value);
    }
  };

  // Open edit modal
  const openEditModal = (template: VMTemplateConfig) => {
    setSelectedTemplate(template);
    setFormData({
      name: template.name,
      description: template.description || '',
      template_vmid: template.template_vmid,
      node: template.node,
      type: template.type,
      default_cores: template.default_cores,
      default_memory: template.default_memory,
      default_disk_size: template.default_disk_size,
      startup_script: template.startup_script || '',
      is_active: template.is_active,
    });
    setSelectedNode(template.node);
    setIsEditModalOpen(true);
  };

  // Handle create
  const handleCreate = () => {
    createMutation.mutate(formData);
  };

  // Handle update
  const handleUpdate = () => {
    if (!selectedTemplate?.id) return;
    updateMutation.mutate({ id: selectedTemplate.id, data: formData });
  };

  // Handle delete
  const handleDelete = () => {
    if (!selectedTemplate?.id) return;
    deleteMutation.mutate(selectedTemplate.id);
  };

  // Toggle active status
  const toggleActiveStatus = (template: VMTemplateConfig) => {
    if (!template.id) return;
    updateMutation.mutate({
      id: template.id,
      data: { is_active: !template.is_active },
    });
  };

  // Format memory for display
  const formatMemory = (mb: number) => {
    if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
    return `${mb} MB`;
  };

  if (templatesLoading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">VM Template Management</h1>
          <p className="text-gray-600 dark:text-gray-400">
            Configure VM templates for course environments
          </p>
        </div>

        <Button variant="primary" onClick={() => {
          setFormData(initialFormData);
          setSelectedNode('');
          setIsCreateModalOpen(true);
        }}>
          <Plus className="h-4 w-4 mr-2" />
          Add Template
        </Button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input
          placeholder="Search templates..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTemplates.length === 0 ? (
          <Card className="col-span-full">
            <CardContent className="p-8 text-center">
              <Box className="h-12 w-12 mx-auto mb-4 text-gray-400" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                No templates found
              </h3>
              <p className="text-gray-600 dark:text-gray-400">
                {searchTerm ? 'Try a different search term' : 'Create your first VM template to get started'}
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredTemplates.map(template => (
            <Card key={template.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-lg ${
                      template.type === 'qemu'
                        ? 'bg-blue-100 dark:bg-blue-900'
                        : 'bg-purple-100 dark:bg-purple-900'
                    }`}>
                      <Server className={`h-5 w-5 ${
                        template.type === 'qemu'
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-purple-600 dark:text-purple-400'
                      }`} />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{template.name}</CardTitle>
                      <span className={`text-xs font-medium uppercase px-1.5 py-0.5 rounded ${
                        template.type === 'qemu'
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                          : 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200'
                      }`}>
                        {template.type}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleActiveStatus(template)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-colors ${
                      template.is_active
                        ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 hover:bg-green-200'
                        : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400 hover:bg-gray-200'
                    }`}
                  >
                    {template.is_active ? (
                      <><CheckCircle className="h-3 w-3" /> Active</>
                    ) : (
                      <><XCircle className="h-3 w-3" /> Inactive</>
                    )}
                  </button>
                </div>
              </CardHeader>
              <CardContent>
                {template.description && (
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                    {template.description}
                  </p>
                )}

                {/* Resource specs */}
                <div className="grid grid-cols-3 gap-2 mb-4">
                  <div className="text-center p-2 bg-gray-50 dark:bg-gray-800 rounded">
                    <Cpu className="h-4 w-4 mx-auto mb-1 text-gray-500" />
                    <span className="text-sm font-medium text-gray-900 dark:text-white">
                      {template.default_cores}
                    </span>
                    <p className="text-xs text-gray-500">Cores</p>
                  </div>
                  <div className="text-center p-2 bg-gray-50 dark:bg-gray-800 rounded">
                    <MemoryStick className="h-4 w-4 mx-auto mb-1 text-gray-500" />
                    <span className="text-sm font-medium text-gray-900 dark:text-white">
                      {formatMemory(template.default_memory)}
                    </span>
                    <p className="text-xs text-gray-500">Memory</p>
                  </div>
                  <div className="text-center p-2 bg-gray-50 dark:bg-gray-800 rounded">
                    <HardDrive className="h-4 w-4 mx-auto mb-1 text-gray-500" />
                    <span className="text-sm font-medium text-gray-900 dark:text-white">
                      {template.default_disk_size} GB
                    </span>
                    <p className="text-xs text-gray-500">Disk</p>
                  </div>
                </div>

                {/* Node and VMID info */}
                <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400 mb-4">
                  <span className="flex items-center gap-1">
                    <Server className="h-3 w-3" />
                    Node: {template.node}
                  </span>
                  <span>VMID: {template.template_vmid}</span>
                </div>

                {/* Startup script indicator */}
                {template.startup_script && (
                  <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 mb-4">
                    <FileCode className="h-3 w-3" />
                    Has startup script
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(template)}
                    className="flex-1"
                  >
                    <Edit2 className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedTemplate(template);
                      setIsDeleteModalOpen(true);
                    }}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={isCreateModalOpen || isEditModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setIsEditModalOpen(false);
          setSelectedTemplate(null);
          setFormData(initialFormData);
        }}
        title={isEditModalOpen ? 'Edit Template' : 'Create Template'}
      >
        <div className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <Label htmlFor="name">Template Name *</Label>
            <Input
              id="name"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              placeholder="e.g., Ubuntu Server 22.04"
            />
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
              placeholder="Brief description of the template"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="node">Proxmox Node *</Label>
              <select
                id="node"
                name="node"
                value={formData.node}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
              >
                <option value="">Select node...</option>
                {nodes?.map(node => (
                  <option key={node.name} value={node.name} disabled={!node.online}>
                    {node.name} {!node.online && '(offline)'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="template_vmid">Source Template *</Label>
              <select
                id="template_vmid"
                name="template_vmid"
                value={formData.template_vmid}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                disabled={!formData.node}
              >
                <option value={0}>{formData.node ? 'Select template...' : 'Select node first'}</option>
                {proxmoxTemplates?.map(t => (
                  <option key={t.vmid} value={t.vmid}>
                    {t.vmid} - {t.name} ({t.type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <Label htmlFor="type">VM Type *</Label>
            <select
              id="type"
              name="type"
              value={formData.type}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
            >
              <option value="qemu">QEMU (Full VM)</option>
              <option value="lxc">LXC (Container)</option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="default_cores">CPU Cores</Label>
              <Input
                id="default_cores"
                name="default_cores"
                type="number"
                min={1}
                max={32}
                value={formData.default_cores}
                onChange={handleInputChange}
              />
            </div>
            <div>
              <Label htmlFor="default_memory">Memory (MB)</Label>
              <Input
                id="default_memory"
                name="default_memory"
                type="number"
                min={512}
                step={512}
                value={formData.default_memory}
                onChange={handleInputChange}
              />
            </div>
            <div>
              <Label htmlFor="default_disk_size">Disk (GB)</Label>
              <Input
                id="default_disk_size"
                name="default_disk_size"
                type="number"
                min={8}
                value={formData.default_disk_size}
                onChange={handleInputChange}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="startup_script">Startup Script (optional)</Label>
            <textarea
              id="startup_script"
              name="startup_script"
              value={formData.startup_script}
              onChange={handleInputChange}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-mono text-sm"
              placeholder="#!/bin/bash&#10;# Commands to run on first boot"
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Script runs when VM is first created (cloud-init or similar)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="is_active"
              name="is_active"
              type="checkbox"
              checked={formData.is_active}
              onChange={handleInputChange}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <Label htmlFor="is_active" className="mb-0">
              Active (available for provisioning)
            </Label>
          </div>

          {(createMutation.isError || updateMutation.isError) && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600" />
              <p className="text-sm text-red-700 dark:text-red-300">
                Failed to save template. Please try again.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-700">
            <Button
              variant="outline"
              onClick={() => {
                setIsCreateModalOpen(false);
                setIsEditModalOpen(false);
                setSelectedTemplate(null);
                setFormData(initialFormData);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={isEditModalOpen ? handleUpdate : handleCreate}
              isLoading={createMutation.isPending || updateMutation.isPending}
              disabled={!formData.name || !formData.node || !formData.template_vmid}
            >
              {isEditModalOpen ? 'Save Changes' : 'Create Template'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setSelectedTemplate(null);
        }}
        title="Delete Template"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-red-100 dark:bg-red-900 rounded-full">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <p className="text-gray-700 dark:text-gray-300">
                Are you sure you want to delete the template{' '}
                <strong>{selectedTemplate?.name}</strong>?
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                This will not affect existing VMs created from this template.
              </p>
            </div>
          </div>

          {deleteMutation.isError && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-sm text-red-700 dark:text-red-300">
                Failed to delete template. Please try again.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setIsDeleteModalOpen(false);
                setSelectedTemplate(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleDelete}
              isLoading={deleteMutation.isPending}
            >
              Delete Template
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default VMTemplateManagement;
