# LiamGPT generated image storage
Use a provisioned private Firebase Storage bucket in the iLiam Firebase project.
Use locked Storage Rules and no public IAM access; clients download via the existing
authenticated LiamGPT API. Do not create download tokens or public object URLs.
The Firebase service accounts used by this service and the retention workflow
need only the necessary access to read/write or clean up these objects. Keep the
existing credentials in their secret stores.

Set `LIAMGPT_FIREBASE_STORAGE_BUCKET` (bucket name only) as a GitHub Actions
repository variable for scheduled cleanup **before** setting it on the LiamGPT
Render service. Use the same bucket in both environments. Check the bucket
exists and permissions are set before enabling the Render setting. On
deployment, verify a generated image in the same signed-in account in a fresh
browser profile, then verify deletion using that test conversation. The feature
only saves new generations. It does not backfill IndexedDB-only images or touch
Community uploads. Existing R2 downloads and cleanup still work if configured.
