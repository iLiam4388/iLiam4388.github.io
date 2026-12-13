# iLiam

Welcome to the source code for my personal website!

🌐 Website: https://iliam4388.github.io

## Features

- 🏠 Home page
- 📸 Photos
- 🎥 Videos
- 📥 Downloads
- 🛒 Store
- [LiamGPT (iLiam AI)](https://iliam4388.github.io/liamgpt.html) — AI chat, image generation, automatic mode selection, and account-synced conversations
- ⭐ GitHub-powered reviews with Giscus

## LiamGPT

LiamGPT uses GPT-OSS 20B for chat and FLUX.1 Schnell for image generation through Cloudflare Workers AI. Auto mode chooses between text and image generation; manual modes are also available. Firebase stores account-specific conversations, conversation-only memory and daily usage counters. Generated image files stay on the generating device.

LiamGPT Pro is a planned $5/month subscription with GPT-OSS 120B and higher personal allowances. The subscription interface and backend are staged; live purchases are not yet enabled. Both plans remain subject to shared platform and provider capacity.

## Built With

- HTML5
- CSS3
- JavaScript
- GitHub Pages
- Giscus

## About

This website is where I share my projects, downloads, videos, photos, and other things I'm working on. It also includes LiamGPT, iLiam's built-in AI assistant.

Feel free to look around and leave a review!

## License

© 2026 iLiam. All rights reserved.

## 3D Rider Studio

[Open 3D Rider](https://iliam4388.github.io/3d-rider.html) from the [Other page](https://iliam4388.github.io/other.html).

- Build with editable cubes, spheres, cylinders, cones, toruses, planes, text, and merging metaballs (ball, ellipsoid, capsule, chain, cluster, ring, and sheet).
- Start from an editable robot, rocket, or miniature desk.
- Select objects on the canvas; move, rotate, and scale with handles or precise numeric inputs.
- Model mesh components with Vertices, Edges, and Faces in the toolbar (1/2/3). Click or tap components, Shift-click to add/remove, or enable Add to selection for touch. X-ray includes hidden vertices and edges. Move, rotate, and scale the selection with handles; Inspector also has local selection coordinates and rotation/scale buttons. Connected coplanar triangles select as polygon faces, so a cube has eight editable vertices, twelve edges, and six faces. UV seams and hard-normal duplicates move together.
- Extrude or subdivide selected faces, or delete components and their attached faces. Subdivision creates individually selectable triangle faces and edges; saved face boundaries also keep a bent quad together. The first edit stores the shape as actual mesh geometry; undo restores the original primitive/text. Mesh edits survive autosave, project save/reopen, and STL/OBJ export.
- Use snapping, undo/redo, duplication, visibility controls, camera presets, and material presets.
- Animate position, rotation, and scale: set a pose, add a keyframe, move the timeline to another time, change the pose, and add another keyframe. Scrub or Play to preview; Stop returns to the beginning.
- Preview rigid-body gravity, bounces and collisions with static objects; soft bodies squash on impact and recover using damped shape springs. Keyframed bodies follow their animation and act as kinematic colliders. Preview physics does not overwrite the saved starting pose.
- Edit text, upload local TTF/OTF or Three.js font JSON, then convert actual glyph geometry to a mesh or a merging metaball surface. Undo restores editable text. Uploaded 3D font data travels with the project.
- Choose standard, toon, normals, or glass shaders alongside the existing material presets.
- Save and reopen `.3drider` projects, including keyframes, physics settings, text, fonts, imported geometry, lights, and materials. Version 1 projects are supported; older STL objects without saved geometry restore as clearly reported placeholders.
- Import STL meshes and export visible models as STL/OBJ or the current camera view as PNG.
- Export animation as GIF or H.264 MP4 from the Export menu (also in the mobile project menu). Choose a timeline range, width, and frame rate. Every frame renders keyframes and deterministic physics at its exact timeline time, without grid, selection, or light markers. Export and cancellation restore the current preview and leave the saved scene unchanged. GIF follows the timeline loop setting; MP4 is a silent video.
- Recover the last workspace from browser storage. Download a project file to keep a portable copy; large scenes may exceed browser storage capacity.

Camera presets stay visible on large screens and disappear at 600px and below. Small screens use full-screen Build, Inspector, Timeline, and project menus, large touch targets, individual numeric axis controls, and tap-to-zoom buttons. The 3D renderer reduces pixel density, shadow work, and metaball resolution on small displays.

The studio is a static HTML/CSS/JavaScript application using Three.js. There is no build step. It requires WebGL2 and a connection to load the pinned Three.js modules; its default geometry font is bundled locally. GIF encoding and native WebCodecs MP4 muxing are bundled locally. Browsers without native H.264 encoding download the pinned single-thread FFmpeg WASM engine on demand; GitHub Pages needs no extra headers. Exports are bounded by frame/pixel budgets to fit browser memory; choose a shorter range, lower frame rate, or smaller size for large scenes. See [encoder dependencies and licenses](vendor/README.md). STL/OBJ exports contain the visible geometry at the current preview time; `.3drider` preserves editable state. Metaballs use a shared surface with blended colors and averaged surface settings; mesh editing applies to primitives, text, and imported/custom meshes. Collision shapes use rotated bounding-box proxies; soft bodies use shape springs, not finite-element or triangle-level simulation. This is a lightweight modeling studio, rather than a full CAD or offline physics application.

## 2D Rider Studio

[Open 2D Rider](https://iliam4388.github.io/2d-rider.html) from the [Other page](https://iliam4388.github.io/other.html), or switch studios from either workspace.

2D Rider uses Canvas 2D without a WebGL dependency. Build and transform shapes, merging metaballs, and text; animate transform keyframes; preview rigid bodies, deformable soft bodies, and bounded liquid particles; upload fonts; convert text to polygon meshes or metaballs; save/reopen projects; and export PNG images. Full-screen touch drawers keep editing tools reachable on watch-sized displays while larger screens show side panels beside the canvas. Font uploads stay local to the browser.

### Local development

Serve the repository with `python -m http.server 8000`, then visit `http://localhost:8000/3d-rider.html`.

The standalone Rider regression test scripts have been removed from the active tree as part of the repository cleanup. They remain recoverable from [the preceding commit](https://github.com/iLiam4388/iLiam4388.github.io/tree/2edd372b21c3b9ed4c3c99dae29605cdca47adcb/tests).

## Community legacy posts and automatic message retention

Community displays the **50 newest posts** with their normal interactions. The
next **200** are displayed as noninteractive *Legacy Posts* with just the
username and post text. Anything beyond those 250 posts is hidden from the
feed and removed by automatic retention.

LiamGPT retains the **20 most recently updated conversations per account**. Creating another conversation or the scheduled retention job removes older conversations and their turns/memory, and evicts cached images from IndexedDB when the account syncs. Private R2 image prefixes are cleaned after a short upload grace period. Configure the optional GitHub Actions secrets `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET` for scheduled R2 cleanup; the authenticated AI backend also retries pending image cleanup when the account opens LiamGPT. Deleted IDs remain as small tombstones to prevent old offline imports from restoring them.

The shared retention engine is in `payments-server/community-retention-core.mjs`. After a successful post or message write the browser sends a best-effort authenticated hint to the existing Render backend, which verifies ownership/membership and cleans only that collection. Concurrent hints are coalesced; message queries project timestamps rather than image payloads, and BulkWriter handles deletions. GitHub Actions remains a fallback for offline/old clients and failed cleanup. The cleanup securely:
- converts posts ranked 51–250 to `legacy: true`, removes images, videos,
  vote counts, featured status, and all nested comments/votes/likes;
- deletes posts older than rank 250, including their nested data;
- permanently deletes messages older than the newest **100 in each private chat**, **50 in each group chat**, and **500 in Public Chat**.

### Enable automatic database cleanup

1. In **Firebase Console** for project `iliam-4d0c9`, open **Project
   settings → Service accounts → Generate new private key**.
2. In this GitHub repository open **Settings → Secrets and variables →
   Actions → New repository secret**. Name it `FIREBASE_SERVICE_ACCOUNT`.
   Paste the **entire JSON contents** of the downloaded Firebase service
   account key as the secret value. **Never commit the key** or paste it
   into HTML, chat, or public issue comments.
3. Go to **Actions → iLiam Community retention → Run workflow** once
   to process existing older content. GitHub Actions then runs it every 30 minutes during rollout.
   The scheduling time is approximate; cleanup is not instantaneous.

Without this secret, the periodic safety sweep cannot run; the authenticated Render backend can still process successful write hints. Retention removes data permanently; export anything
you need before enabling it.
