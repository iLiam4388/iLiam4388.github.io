# Private R2 source backup (phase 1)

This manual workflow copies every tracked file on main into a commit-specific private R2 prefix, downloads the copy again, and verifies byte equality. It never deletes repository files or changes hosting, Firebase, Render or GitHub Pages. It backs up the current tracked tree, not Git history, untracked files, or GitHub Actions secrets.

1. Create an R2 Standard storage bucket named `iliam-source-backup`. Leave public access disabled.
2. Create bucket-scoped Object Read & Write S3 credentials in the R2 dashboard.
3. In GitHub Settings > Secrets and variables > Actions, create repository secrets `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_ENDPOINT` (the HTTPS S3 API endpoint, without a trailing slash).
4. Under Variables create `R2_BUCKET` with value `iliam-source-backup`.
5. In Actions, manually run **Copy iLiam source to private R2** on main.
6. A successful workflow writes a verified-commit.txt marker alongside the files. Do not delete any GitHub source after this step. Future synchronization and restoration must be designed and tested separately.

Do not paste credentials into chat or commit them to the repository. Each separate commit snapshot uses additional R2 storage.
