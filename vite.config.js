import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Mặc định Vite chỉ nghe ở IPv6 (::1) trên máy này, nên mở http://127.0.0.1:5173
    // (hoặc trình duyệt/VPN dùng IPv4 cho localhost) sẽ không vào được.
    // Ghi rõ IPv4 để cả http://localhost:5173 lẫn http://127.0.0.1:5173 đều chạy.
    // Chỉ mở trong máy, không lộ ra mạng LAN.
    host: '127.0.0.1',
    port: 5173
  }
})
