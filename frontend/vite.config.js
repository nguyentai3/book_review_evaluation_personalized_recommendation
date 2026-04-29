import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'




// https://vite.dev/config/
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:5001',
    },
  },
  theme:{
  extend:{
    colors:{
      'primary':'#1877F2',
      'secondary':'#0D0842',
      'blackBG':'#F3F3F3',
      'Favorite':'#FF5841'
    },
    fontFamily:{
      'primary':["Montserrat", "sans-serif"],
      'secondary':["Nunito Sans", "sans-serif"]
    }
  },
},
  plugins: [
     tailwindcss(),
    react()
   ],

})
