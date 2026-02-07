/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      {
        source: '/',
        destination: '/template-kit/home/',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
