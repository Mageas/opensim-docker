# Account portal

A small website next to the grid. Visitors create an avatar, log in, see their account, change their avatar's name or password and delete their account. The map of the regions is a site of its own: [Maps](maps.md).

It runs as the `web` service and works directly on OpenSim's tables, so a change applies to the viewer at the next login.


## Pages

| Page | What it does |
| --- | --- |
| `/signup` | Creates the avatar as the console's `create user` does, inventory and default outfit included |
| `/login` | Avatar name and password, as in the viewer |
| `/account` | Status in the grid, creation date, last login, UUID |
| `/account/name` | Gives the avatar a new name, once a month, after asking for the password |
| `/account/password` | Sets a new password, at least 15 characters |
| `/account/payment` | Saves the card the viewer charges when buying currency, with payments on ([Payments](payments.md)) |
| `/account/delete` | Deletes the avatar, after asking for the password |

Deleting removes the account, its inventory, appearance, friends, profile, group memberships and offline messages. Objects left in the regions stay.

An avatar that has currency types its exact balance to delete its account. The currency goes back to the grid and the balance is set to zero: it is not paid back.

A new name works in the viewer at once and the old one stops. The avatar keeps its inventory, friends and groups. Regions keep names in a cache for up to an hour (`reset user cache` in the console clears it) and viewers keep their own, so others may see the old name for a while. The portal refuses a new name while the avatar is in the grid, and for an estate owner. Each change is kept in `web_name_changes`.

The portal refuses to delete an avatar that is in the grid, an estate owner, or an administrator. Do those from the console.

To close account creation, set `PORTAL_SIGNUP_ENABLED` to `false` and redeploy. The signup links disappear, and avatars made before keep their access.

The header links to the map when `MAPS_URL` is set. With `MAPS_LOGIN_REQUIRED`, the map sends its visitors to `/maps/pass`, which asks them to log in, then sends them back with a pass.


## Develop

In `web/`, with Docker running (the tests start MariaDB with OpenSim's schema):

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

To run it against a database, copy `web/.env.example` to `web/.env`, fill it in, then:

```bash
pnpm setup-db
```

```bash
pnpm dev
```
