import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'be.ticketkluis.app',
  appName: 'TicketKluis',
  webDir: 'dist',
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
    },
  },
};

export default config;
