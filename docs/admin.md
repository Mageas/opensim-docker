# Admin

A dashboard for the grid's administrators, on a site of its own. It runs as the `admin` service. Only avatars of level 200 and above can log in.


## Make the first admin

In the [simulator's console](operations.md#console):

```
set user level Admin Opensim 200
```

Level 200 also makes the avatar a god in the regions: it can edit any object and any parcel.

An avatar whose level goes below 200 is logged out of the admin at its next page.


## Open it

Locally, once `docker compose up -d` has run: <http://localhost:3002>.

On Coolify, the admin listens on the server's loopback only. Open a tunnel from your computer:

```bash
ssh -L 3002:127.0.0.1:3002 rc.world.example.com
```

Then open <http://localhost:3002>. Coolify generates `SERVICE_PASSWORD_MYSQLADMIN` and `SERVICE_PASSWORD_64_REMOTEADMIN` when the compose is pasted.

To give the admin a host of its own instead, set `ADMIN_URL` (e.g. `https://admin.world.example.com`), give the `admin` service that domain with `:3000`, and remove its `ports` lines.

To create regions, publish a range of UDP ports on `opensim` in the compose (e.g. `"9101-9108:9101-9108/udp"`), open it in the firewall, and set `ADMIN_REGION_PORTS` to the same range.

Log in with the avatar's name and password, as in the viewer. A session lasts 12 hours.


## Pages

| Page | What it shows |
| --- | --- |
| **Overview** | How many avatars the grid has, and how many are in it now |
| **Avatars** | Every avatar by name, 50 per page, with its balance, and a search on the start of the first name, the last name or both |
| An avatar | Its level, e-mail, dates, estate and saved card, its purchases and its former names |
| **Create an avatar** | A new avatar, dressed and with its inventory, as when it signs up on the portal |
| **The name** | A new name for the avatar, refused while it is in the grid or owns an estate. The portal's monthly limit does not apply, and the change does not count towards it |
| **The password** | A new password for the avatar, with the portal's rules. Its portal sessions end; a viewer already logged in stays so |
| **The e-mail** | The avatar's address, up to 64 plain characters; blank removes it |
| **The level** | Banned (the simulator refuses its logins, its portal sessions end), resident or admin. An admin's own level stays as it is, so the grid always keeps one. OpenSim acts on the level at the next login |
| **The currency** | With the Money Server: the balance, the last 50 transfers, and forms to add currency from the grid or take it back, each with a reason. An avatar the Money Server does not know yet, until it enters a region, cannot get any |
| **Delete the avatar** | After its name is typed again: the account, inventory, appearance, friends, messages, profile and group memberships. Refused while it is in the grid, owns an estate, has a level above resident, is your own, has currency left, or has a saved card and the admin has no `STRIPE_SECRET_KEY` |
| **Regions** | Every region of the simulator's `Regions` folder, with its location, size, UDP port and avatars |
| A region | Whether it runs, the avatars in it, each with **Log out**, and forms to send a message to the region, restart it, set how many avatars it takes at once, and save an OAR backup in the simulator's `backups` folder |
| **Create a region** | A new region on a free UDP port of `REGION_PORTS`, at a free place, in an estate that exists. It starts at once and its file goes into the `Regions` folder |
| **Delete the region** | After its name is typed again: the simulator erases every object in it, the region leaves its `Regions` file, and its port goes back to the free ones. Refused while avatars are in it, for the last region, and for a region the simulator does not run. Save an OAR backup first |
| **Message to the grid** | A message to every avatar in every region |
| **Activity** | What each admin changed, newest first, 50 per page |


## How it works

The admin has its own MariaDB account, `opensim_admin`. `web-setup` creates it at each deploy, with its tables: `admin_sessions` and `admin_actions`. It can read accounts, `GridUser`, estates and the portal's customers, purchases and name changes, create, rename and delete avatars, set their passwords, e-mails and levels, end their portal sessions (without reading them), keep its own sessions and log its changes.

Each change is a row of **Activity**, written in the same transaction as the change: one never lands without the other. Currency is the exception: the Money Server moves it in its own transaction, and the row comes once it has answered.

The currency goes through the Money Server (`MONEY_SERVER_URL`, `MONEY_SCRIPT_KEY`, as the portal's), which shows the new balance in the avatar's viewer with "… added to your balance." or "… taken from your balance.". The admin reads balances and history from the Money Server's tables, which `web-setup` grants once they exist: the money service creates them at its first start.

With `STRIPE_SECRET_KEY`, the portal's key, a renamed avatar's Stripe customer gets the new name too, and a deleted avatar's is deleted.

The regions go through the simulator's RemoteAdmin, which the entrypoint turns on with `OPENSIM_REMOTE_ADMIN_PASSWORD`, on port 9500: no compose publishes it, so only the Docker network reaches it. The admin needs the same password in `REMOTE_ADMIN_PASSWORD`, the address in `REMOTE_ADMIN_URL`, and the `Regions` volume in `REGIONS_DIR`. The admin mounts the `Regions` volume writable: OpenSim leaves the file of a region it created while running when it deletes it, so the admin removes that section itself, or the region would come back at the next start.

New regions take their UDP port from `REGION_PORTS`, such as `9101-9108`: ports that the compose already publishes and the firewall lets through, since no web page can open them. Blank turns creation off. The address viewers reach a new region at comes from the other regions' files.

A message to a region and the avatar limit go through the simulator's console; the admin checks that the region runs first, since a console command for a region that does not would reach every region.

Its address is never indexed: every page tells search engines to stay away.


## Develop

In `admin/`, with Docker running (the tests start MariaDB):

```bash
pnpm install
```

```bash
pnpm exec playwright install chromium
```

```bash
pnpm test
```

To run it against a grid, copy `admin/.env.example` to `admin/.env`, fill it in, then:

```bash
pnpm dev
```
