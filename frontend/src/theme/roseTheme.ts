import { createTheme } from '@mui/material/styles';

export const roseModernTheme = createTheme({
  direction: 'rtl',
  typography: {
    fontFamily: '"Vazirmatn", "IRANSansX", "Tahoma", sans-serif',
    h1: { fontWeight: 900 },
    h2: { fontWeight: 800 },
    h3: { fontWeight: 800 },
    h4: { fontWeight: 700 },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700 },
    button: { fontWeight: 700, textTransform: 'none' },
  },
  shape: {
    borderRadius: 20,
  },
  palette: {
    mode: 'light',
    primary: {
      main: '#DF6674',      // رنگ صورتی رز اصلی لوگو
      light: '#F497A2',
      dark: '#C24656',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#6D9F8E',      // سبز مریم‌گلی مکمل بنر
      light: '#98C4B5',
      dark: '#4D7A6B',
      contrastText: '#FFFFFF',
    },
    background: {
      default: '#FFF7F5',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#1E1B24',
      secondary: '#645D6B',
    },
  },
});
