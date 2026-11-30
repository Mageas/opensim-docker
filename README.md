# OpenSim Docker

OpenSimulator (standalone, MariaDB) in a Docker image built by GitHub Actions and deployed with Coolify, with an [account portal](docs/portal.md) where visitors create their avatar, a [map](docs/maps.md) of the regions and an [admin dashboard](docs/admin.md).

Each build is published as `rc` and runs on a test instance. Once you have checked it, **Promote to stable** turns it into the `stable` image that production runs.


## Deploy on Coolify

1. [Publish the image](docs/coolify/01-publish-the-image.md)
2. [Prepare the server](docs/coolify/02-prepare-the-server.md)
3. [Deploy the RC instance](docs/coolify/03-deploy-the-rc-instance.md)
4. [Go live](docs/coolify/04-go-live.md)
5. [Automate deploys](docs/coolify/05-automate-deploys.md)

Then: [Configuration](docs/configuration.md), [Operations](docs/operations.md), [Account portal](docs/portal.md), [Maps](docs/maps.md), [Admin](docs/admin.md), [Payments](docs/payments.md) and [Load test from Windows](docs/load-test.md).


## Run locally

Copy the settings, then set `OPENSIM_PUBLIC_HOST` and the passwords:

```bash
cp .env.example .env
```

The container runs as uid 1000 and writes its backups to `./backups`:

```bash
mkdir -p backups
sudo chown 1000:1000 backups
```

Build and start. The first build takes a few minutes:

```bash
docker compose up -d --build
```

When `docker compose logs opensim` shows `LOGINS ENABLED`, connect a viewer to `http://127.0.0.1:9000/`.

The account portal is on `http://localhost:3000`, the map on `http://localhost:3001`, the admin on `http://localhost:3002`.
