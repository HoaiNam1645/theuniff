import { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};

/* Chế độ tối đang bị vô hiệu hoá theo yêu cầu.
   Nút chuyển vẫn hiện trên giao diện nhưng ở trạng thái khoá — giấu hẳn nút đi
   thì người dùng tưởng mất tính năng, còn để nút bấm được mà không đổi gì thì
   họ tưởng hỏng.
   Mở lại: đổi cờ này thành false, không phải sửa chỗ nào khác. */
export const KHOA_CHE_DO_TOI = true;

export const ThemeProvider = ({ children }) => {
    // Check localStorage or system preference for initial theme
    const getInitialTheme = () => {
        // Chế độ tối đang KHOÁ — xem KHOA_CHE_DO_TOI bên dưới. Bỏ qua cả lựa
        // chọn cũ trong localStorage, nếu không thì ai từng bật tối sẽ mắc kẹt
        // ở nền tối mà nút chuyển lại không bấm được.
        if (KHOA_CHE_DO_TOI) return 'light';

        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            return savedTheme;
        }
        /* Mặc định LUÔN là chế độ sáng, kể cả trên điện thoại.
           Trước đây bám theo cài đặt hệ điều hành, nên ai để máy ở chế độ tối là
           mở app ra thấy nền tối ngay lần đầu — trong khi giao diện này được
           dựng và kiểm chủ yếu ở chế độ sáng. Người dùng vẫn tự bật tối được,
           lựa chọn đó lưu lại trong localStorage và được tôn trọng ở trên. */
        return 'light';
    };

    const [theme, setTheme] = useState(getInitialTheme);
    const [isTransitioning, setIsTransitioning] = useState(false);

    // Apply theme to document
    useEffect(() => {
        const root = document.documentElement;

        // Add transition class for smooth theme change
        setIsTransitioning(true);

        // Remove old theme class and add new one
        root.classList.remove('light-theme', 'dark-theme');
        root.classList.add(`${theme}-theme`);

        // Also set data attribute for CSS selectors
        root.setAttribute('data-theme', theme);

        // Save to localStorage
        localStorage.setItem('theme', theme);

        // Remove transition class after animation
        const timer = setTimeout(() => {
            setIsTransitioning(false);
        }, 300);

        return () => clearTimeout(timer);
    }, [theme]);

    // Listen for system theme changes
    /* Không còn theo dõi cài đặt sáng/tối của hệ điều hành.
       Mặc định là chế độ sáng; ai muốn tối thì tự bật, lựa chọn đó lưu trong
       localStorage và luôn được ưu tiên. Trước đây khối này tự đổi giao diện
       giữa chừng khi hệ điều hành chuyển sang tối theo giờ. */


    const toggleTheme = () => {
        if (KHOA_CHE_DO_TOI) return;
        setTheme(prev => prev === 'light' ? 'dark' : 'light');
    };

    const setLightTheme = () => setTheme('light');
    const setDarkTheme = () => { if (!KHOA_CHE_DO_TOI) setTheme('dark'); };

    const isDark = theme === 'dark';
    const isLight = theme === 'light';

    return (
        <ThemeContext.Provider value={{
            theme,
            toggleTheme,
            setLightTheme,
            setDarkTheme,
            isDark,
            isLight,
            isTransitioning,
            khoaCheDoToi: KHOA_CHE_DO_TOI
        }}>
            {children}
        </ThemeContext.Provider>
    );
};

export default ThemeContext;
