import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' để chạy được ở bất kỳ đường dẫn nào trên GitHub Pages (vd: /ten-repo/)
export default defineConfig({
  base: './',
  plugins: [react()],
  // Ảnh Bubu / Dudu nằm ở dao-vang/bubu, dao-vang/dudu (ngoài thư mục client)
  server: { fs: { allow: ['..'] } },
});
