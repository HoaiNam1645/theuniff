/**
 * Get full avatar URL
 * @param {string} avatar - Avatar path or URL
 * @returns {string} Full avatar URL
 */
export const getAvatarUrl = (avatar) => {
  if (!avatar) return null;
  
  // Nếu đã là URL đầy đủ (http:// hoặc https://)
  if (avatar.startsWith('http://') || avatar.startsWith('https://')) {
    return avatar;
  }
  
  // Nếu là đường dẫn tương đối từ storage
  // Giả sử backend serve storage tại /storage
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
  const BASE_URL = API_BASE_URL.replace('/api', ''); // Remove /api to get base URL
  
  // Nếu avatar bắt đầu với /storage
  if (avatar.startsWith('/storage')) {
    return `${BASE_URL}${avatar}`;
  }
  
  // Nếu avatar bắt đầu với storage/ (không có /)
  if (avatar.startsWith('storage/')) {
    return `${BASE_URL}/${avatar}`;
  }
  
  // Mặc định thêm /storage/ vào đầu
  return `${BASE_URL}/storage/${avatar}`;
};

/**
 * Get avatar URL or default
 * @param {object} user - User object
 * @returns {string|null} Avatar URL or null
 */
export const getUserAvatar = (user) => {
  if (!user?.profile?.avatar) {
    return null;
  }
  
  return getAvatarUrl(user.profile.avatar);
};
