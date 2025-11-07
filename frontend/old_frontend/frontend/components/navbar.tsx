import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from "@/app/context/auth-context";
import { Sun, Moon, LogOut, User, LayoutDashboard, Users, School } from 'lucide-react';
import Link from 'next/link';

export default function NavBar() {
  const { user, logout, isLoading } = useAuth();
  const [darkMode, setDarkMode] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const router = useRouter();

  useEffect(() => {
    // Check for dark mode preference
    const isDarkMode = localStorage.getItem('darkMode') === 'true';
    setDarkMode(isDarkMode);
    
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleDarkMode = () => {
    const newDarkMode = !darkMode;
    setDarkMode(newDarkMode);
    localStorage.setItem('darkMode', String(newDarkMode));
    
    if (newDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const toggleDropdown = () => {
    setShowDropdown(!showDropdown);
  };

  const closeDropdown = () => {
    setShowDropdown(false);
  };

  const isAdmin = user && user.role === "admin";
  const isInstructor = user && user.role === "instructor";

  return (
    <nav className="bg-unr-blue text-white p-4 sticky top-0 z-50 shadow-md">
      <div className="container mx-auto flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <Link href="/" className="text-xl font-bold">
            Nevada Cyber Range
          </Link>
          
          {!isLoading && user && (
            <div className="hidden md:flex space-x-4">
              <Link 
                href="/dashboard" 
                className="hover:text-blue-200 transition-colors flex items-center"
              >
                <LayoutDashboard size={18} className="mr-1" />
                Dashboard
              </Link>
              
              {isInstructor && (
                <Link 
                  href="/instructor" 
                  className="hover:text-blue-200 transition-colors flex items-center"
                >
                  <School size={18} className="mr-1" />
                  Instructor View
                </Link>
              )}
              
              {isAdmin && (
                <Link 
                  href="/admin" 
                  className="hover:text-blue-200 transition-colors flex items-center"
                >
                  <Users size={18} className="mr-1" />
                  Admin Dashboard
                </Link>
              )}
            </div>
          )}
        </div>
        
        <div className="flex items-center space-x-4">
          <button 
            onClick={toggleDarkMode}
            className="p-2 rounded-full hover:bg-blue-700 transition-colors"
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          
          {!isLoading && user && (
            <div className="relative">
              <button
                onClick={toggleDropdown}
                className="flex items-center space-x-2 hover:text-blue-200 transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-blue-700 flex items-center justify-center">
                  {user.username?.[0]?.toUpperCase() || "U"}
                </div>
                <span className="hidden md:inline">{user.name || user.username}</span>
              </button>
              
              {showDropdown && (
                <div 
                  className="absolute right-0 mt-2 w-48 py-2 bg-white dark:bg-gray-800 rounded-md shadow-xl z-50"
                  onMouseLeave={closeDropdown}
                >
                  <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-700">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{user.name || user.username}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
                  </div>
                  
                  <Link 
                    href="/profile"
                    className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                    onClick={closeDropdown}
                  >
                    <User size={16} className="mr-2" />
                    My Profile
                  </Link>
                  
                  <button
                    onClick={() => {
                      closeDropdown();
                      handleLogout();
                    }}
                    className="block w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                  >
                    <LogOut size={16} className="mr-2" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}