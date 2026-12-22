import api from './api';
import { decodeToken } from '../utils/helpers';

const saveAuthSession = (accessToken, email, fallbackName) => {
  const decoded = decodeToken(accessToken);
  // Standardize role to lowercase for frontend routing consistency
  const role = decoded ? decoded.role.toLowerCase() : 'restaurant';
  const name = decoded ? (decoded.name || fallbackName || `Demo ${decoded.role}`) : (fallbackName || 'Demo User');

  localStorage.setItem('auth_token', accessToken);
  localStorage.setItem('user_role', role);
  localStorage.setItem('user_info', JSON.stringify({ name, email, role }));

  return {
    data: {
      token: accessToken,
      user: { name, email, role }
    }
  };
};

export const authService = {
  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    return saveAuthSession(response.data.access_token, email);
  },

  register: async (name, email, password, role) => {
    const response = await api.post('/auth/register', { name, email, password, role });
    return saveAuthSession(response.data.access_token, email, name);
  },

  logout: async () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_role');
    localStorage.removeItem('user_info');
    return { data: { success: true } };
  },

  getMe: async () => {
    const token = localStorage.getItem('auth_token');
    if (!token) throw new Error('Unauthorized');
    
    const userInfoStr = localStorage.getItem('user_info');
    const userInfo = userInfoStr ? JSON.parse(userInfoStr) : null;
    if (userInfo) {
      return { data: userInfo };
    }
    
    const decoded = decodeToken(token);
    if (!decoded) throw new Error('Unauthorized');
    
    const role = decoded.role.toLowerCase();
    const name = decoded.name || `Demo ${decoded.role}`;
    const email = `${role}@example.com`;
    return {
      data: { name, email, role }
    };
  }
};

export default authService;
