import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Doc ca .env.local de khong phai dat bien tay moi lan chay
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  return {
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1000, // Increase warning limit to 1000kb
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          i18n: ['i18next', 'react-i18next', 'i18next-browser-languagedetector'],
          charts: ['recharts'],
          utils: ['date-fns', 'html5-qrcode']
        }
      }
    }
  },
  server: {
    port: 5001,
    host: true,
    allowedHosts: [
      '240a8f2bd73d.ngrok-free.app'
    ],
    headers: {
      'ngrok-skip-browser-warning': 'true'
    },
    /* Cầu chuyển tiếp lúc chạy dev.
       Trỏ thẳng frontend sang https://lemiex.us/api thì trình duyệt chặn vì
       CORS — server chỉ cho phép gốc https://lemiex.us. Nới CORS trên máy chủ
       thật chỉ để tiện dev là mở cửa không đáng, nên để Vite gọi hộ: trình
       duyệt chỉ thấy localhost:5001/api (cùng gốc, không CORS), Vite mới là bên
       gọi ra ngoài.
       Mặc định vẫn là Laravel ở máy; đặt VITE_PROXY_DICH để trỏ nơi khác:
         VITE_PROXY_DICH=https://lemiex.us npm run dev */
    proxy: (() => {
      const dich = env.VITE_PROXY_DICH || 'http://localhost:8000';
      const chung = { target: dich, changeOrigin: true, secure: dich.startsWith('https') };
      return { '/api': chung, '/pes-api': chung };
    })()
  }
  }
})
