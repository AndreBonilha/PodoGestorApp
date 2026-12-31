module.exports = {
      content: ['./public/index.html', './public/app.js'],
      theme: {
        extend: {
          fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
          colors: {
            petrol: {
              DEFAULT: 'rgb(var(--pg-primary) / <alpha-value>)',
              dark: 'rgb(var(--pg-primary-dark) / <alpha-value>)',
              light: 'rgb(var(--pg-primary-light) / <alpha-value>)'
            },
            mint: {
              DEFAULT: 'rgb(var(--pg-accent) / <alpha-value>)',
              soft: 'rgb(var(--pg-accent-soft) / <alpha-value>)',
              dark: 'rgb(var(--pg-accent-dark) / <alpha-value>)'
            },
            teal: {
              100: 'rgb(var(--pg-on-primary-soft) / <alpha-value>)',
              200: 'rgb(var(--pg-on-primary-muted) / <alpha-value>)',
              300: 'rgb(var(--pg-on-primary-accent) / <alpha-value>)',
              400: 'rgb(var(--pg-accent-hover) / <alpha-value>)'
            },
            slate: { 50: 'rgb(var(--pg-canvas) / <alpha-value>)' }
          }
        }
      }
    };
