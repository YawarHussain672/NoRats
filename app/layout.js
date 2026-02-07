export const metadata = {
  title: 'Norats Clone',
  description: 'Next.js wrapper for the Norats template clone',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
