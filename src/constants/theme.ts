import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#11181C',
    textSecondary: '#60646C',
    background: '#F5F6F8',
    card: '#FFFFFF',
    border: '#E0E1E6',
    primary: '#1F7A5C',
    primaryText: '#FFFFFF',
    danger: '#C0392B',
    warning: '#D68910',
    success: '#1F7A5C',
  },
  dark: {
    text: '#ECEDEE',
    textSecondary: '#A0A4AA',
    background: '#0E0F11',
    card: '#1A1C1F',
    border: '#2E3135',
    primary: '#3DBE8B',
    primaryText: '#0E0F11',
    danger: '#E57364',
    warning: '#F0B04A',
    success: '#3DBE8B',
  },
} as const;

export type Theme = { [K in keyof typeof Colors.light]: string };

export const Spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const Radius = 12;

export const MonoFont = Platform.select({ ios: 'Menlo', default: 'monospace' });
