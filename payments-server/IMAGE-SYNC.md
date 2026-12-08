# LiamGPT image sync

Configure a private Cloudflare R2 bucket and set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET on the sandbox AI Render service. Use bucket-scoped read/write credentials. Images are served only through authenticated owner-scoped endpoints and cached in IndexedDB. Without configuration, images remain local. Existing local-only images are not automatically uploaded.
