# 4. Go live

Production runs the `stable` image, which only exists after a promotion.

1. Test the RC instance: login, region, objects, scripts, teleport.
2. Run [Promote to stable](https://github.com/Mageas/opensim-docker/actions/workflows/promote.yml) four times: image `opensim` with the `build-<n>` tag from the **Build image** summary, then images `opensim-web`, `opensim-maps` and `opensim-admin` with the tag from the **Build apps** summary, the same for the three.
3. Create a second Coolify resource as in [step 3](03-deploy-the-rc-instance.md), with the domains `https://account.world.example.com:3000` on `web` and `https://maps.world.example.com:3000` on `maps`, and:

   | Variable | Value |
   | --- | --- |
   | `OPENSIM_PUBLIC_HOST` | `world.example.com` |
   | `OPENSIM_IMAGE_TAG` | `stable` |
   | `OPENSIM_PORT` | `9000` |
   | `PORTAL_URL` | `https://account.world.example.com` |
   | `MAPS_URL` | `https://maps.world.example.com` |

4. Open port 9000 as in [step 2](02-prepare-the-server.md), then deploy.
5. To sell currency, add the live Stripe keys: [Go live with payments](../payments.md#go-live).

Before each later promotion, [back up](../operations.md#back-up) the production database: OpenSim upgrades it on start and cannot downgrade it.

---

Previous: [3. Deploy the RC instance](03-deploy-the-rc-instance.md) · Next: [5. Automate deploys](05-automate-deploys.md)
