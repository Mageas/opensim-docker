# Maps

A map of every region, on a site of its own, like Second Life's maps. It runs as the `maps` service.


## Addresses

| Address | What it shows |
| --- | --- |
| `/` | The whole map |
| `/<region>` | The map around the region, a pin in its middle |
| `/<region>/<x>/<y>/<z>` | A pin at that place: metres east and north of the region's south-west corner, then the height |

A click on the map pins the place under it and puts its address in the browser. Closing the bubble removes the pin. The bubble over the pin and the panel on the left both have **Teleport**, which opens the place in the viewer.

The panel shows the pinned region's figures, refreshed every 10 seconds, the occupied regions and the full list. **Avatars online** shows or hides the number of avatars in each region.

**Portal** in the header, and **Create an avatar** in the bubble, lead to the portal (`PORTAL_URL`).


## How it works

The map reads the region list from the simulator's `Regions` volume, mounted read-only, and the tiles and figures from the simulator over the Docker network. It does not start without that volume.

It counts avatars with its own MariaDB account, `opensim_maps`, which can only read `GridUser`. `web-setup` creates it at each deploy.

A region added to `Regions/*.ini` shows up within 10 seconds. Its tile appears once the simulator has started it.

The map is public. To show it to avatars logged in to the portal only, set `MAPS_LOGIN_REQUIRED` to `true` and redeploy. A visitor then goes through the portal's login page and comes back to the page asked for. Logging out of the portal closes the map too.

To hide it from everyone, leave the `maps` service without a domain and clear `MAPS_URL`.

The theme switch in the header keeps its choice. To share it with the portal, set `THEME_COOKIE_DOMAIN` to a domain above both hosts, e.g. `world.example.com` for `account.world.example.com` and `maps.world.example.com`.


## Develop

In `maps/`, with Docker running (the tests start MariaDB):

```bash
pnpm install
```

```bash
pnpm exec playwright install chromium
```

`pnpm install` sets up the whole workspace: the portal, the map, the admin and `packages/shared`, the styles, components and helpers they share. Its checks run in `packages/shared` with `pnpm lint`, `pnpm check` and `pnpm test`.

```bash
pnpm test
```

To run it against a grid, copy `maps/.env.example` to `maps/.env`, fill it in, then:

```bash
pnpm dev
```
