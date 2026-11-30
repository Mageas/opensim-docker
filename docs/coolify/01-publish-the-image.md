# 1. Publish the image

You need a server managed by Coolify, a domain name, and an OpenSim viewer such as [Firestorm](https://www.firestormviewer.org/).

Open [Build image](https://github.com/Mageas/opensim-docker/actions/workflows/build.yml) and click **Run workflow**. Then do the same with [Build apps](https://github.com/Mageas/opensim-docker/actions/workflows/build-apps.yml), which builds the portal, the map and the admin.

The images are published as `ghcr.io/mageas/opensim:rc`, `ghcr.io/mageas/opensim-web:rc`, `ghcr.io/mageas/opensim-maps:rc` and `ghcr.io/mageas/opensim-admin:rc`.

The repository is private, so the images are too. Either make them public in their package settings ([opensim](https://github.com/users/Mageas/packages/container/opensim/settings), [opensim-web](https://github.com/users/Mageas/packages/container/opensim-web/settings), [opensim-maps](https://github.com/users/Mageas/packages/container/opensim-maps/settings), [opensim-admin](https://github.com/users/Mageas/packages/container/opensim-admin/settings)), or log the server in to GHCR in the next step.

---

Next: [2. Prepare the server](02-prepare-the-server.md)
