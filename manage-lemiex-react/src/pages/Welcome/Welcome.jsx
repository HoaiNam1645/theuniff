import React from 'react';
import { useTranslation } from 'react-i18next';
import { Hand } from 'lucide-react';
import authService from '../../services/authService';

const Welcome = () => {
    const { t } = useTranslation();
    const user = authService.getUser();
    const role = user?.role?.name || user?.role;

    return (
        <div className="welcome-page" style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            minHeight: '70vh',
            textAlign: 'center',
            color: '#6b7280',
            padding: '24px'
        }}>
            <div style={{
                marginBottom: '24px',
                color: '#7c3aed',
                animation: 'bounce 2s infinite'
            }}><Hand size={24} /></div>

            <h1 style={{
                color: '#111827',
                marginBottom: '16px',
                fontSize: '32px',
                fontWeight: 'bold',
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text'
            }}>
                {t('welcome.title', 'Welcome Back!')}
            </h1>

            <p style={{
                maxWidth: '500px',
                lineHeight: '1.6',
                fontSize: '18px',
                marginBottom: '32px'
            }}>
                {t('welcome.subtitle', `Hello ${user?.username || 'User'}, your workspace is ready. Select a menu item to start working.`)}
            </p>

            <div style={{
                padding: '16px 24px',
                background: '#f3f4f6',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: '500'
            }}>
                Vai trò hiện tại: <span style={{ color: '#7c3aed' }}>{role}</span>
            </div>

            <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
      `}</style>
        </div>
    );
};

export default Welcome;
