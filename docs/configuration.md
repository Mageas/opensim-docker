# Configuration

| Variable | Default | Notes |
| --- | --- | --- |
| `OPENSIM_PUBLIC_HOST` | required | Address viewers use to reach the server |
| `OPENSIM_PORT` | `9000` | TCP and UDP port |
| `OPENSIM_IMAGE_TAG` | `stable` | Coolify only: `rc`, `stable`, `stable-previous` or `build-<n>` |
| `OPENSIM_GRID_NAME` | `My OpenSim` | |
| `OPENSIM_GRID_NICK` | `myopensim` | |
| `OPENSIM_WELCOME` | `Welcome!` | Login screen message |
| `OPENSIM_PHYSICS` | `BulletSim` | Use `ubODE` on ARM |
| `OPENSIM_HYPERGRID` | `false` | Allows teleports to other grids |
| `OPENSIM_REGION_NAME` | `My Region` | First start only |
| `OPENSIM_REGION_LOCATION` | `1000,1000` | First start only |
| `OPENSIM_REGION_SIZE` | `256` | First start only, a multiple of 256 |
| `OPENSIM_ESTATE_NAME` | `My Estate` | First start only |
| `OPENSIM_OWNER_FIRSTNAME` | `Admin` | First start only |
| `OPENSIM_OWNER_LASTNAME` | `Opensim` | First start only |
| `OPENSIM_OWNER_EMAIL` | `admin@example.com` | First start only |
| `MYSQL_BUFFER_POOL` | `512M` | MariaDB memory |
| `PORTAL_URL` | required | Coolify only: the account portal's address, e.g. `https://account.world.example.com` |
| `PORTAL_SIGNUP_ENABLED` | `true` | `false` closes account creation on the portal; existing avatars still log in |
| `MAPS_URL` | blank | Coolify only: the map's address, e.g. `https://maps.world.example.com`; required by the `maps` service, blank hides the portal's link |
| `MAPS_LOGIN_REQUIRED` | `false` | `true` shows the map to avatars logged in to the portal only |
| `THEME_COOKIE_DOMAIN` | blank | A domain above the sites, e.g. `world.example.com`, so a theme chosen on one applies to the others. A site whose host is not under it keeps its own choice |
| `ADMIN_URL` | `http://localhost:3002` | Coolify only: the admin's address. The default is the end of an SSH tunnel: see [Admin](admin.md#open-it) |
| `ADMIN_REGION_PORTS` | blank | UDP ports for the regions the admin creates, e.g. `9101-9108`, published on `opensim` and opened in the firewall; blank turns region creation off |
| `STRIPE_SECRET_KEY` | blank | Turns payments on: see [Payments](payments.md) |
| `STRIPE_WEBHOOK_SECRET` | blank | Required with payments |
| `CURRENCY_PER_EURO` | blank | Required with payments: currency units one euro buys |
| `PURCHASE_MAX_EUROS` | blank | Required with payments: the most one purchase charges |

On Coolify the passwords are generated: `SERVICE_PASSWORD_OWNER` for the admin account, `SERVICE_PASSWORD_MYSQL` and `SERVICE_PASSWORD_MYSQLROOT` for the database, `SERVICE_PASSWORD_MYSQLWEB` for the portal's database account, `SERVICE_PASSWORD_MYSQLMAPS` for the map's, `SERVICE_PASSWORD_MYSQLADMIN` for the admin's, `SERVICE_PASSWORD_64_MAPSPASS` for the pass the portal gives the map, `SERVICE_PASSWORD_64_REMOTEADMIN` for the simulator's RemoteAdmin, which the admin manages regions through, `SERVICE_PASSWORD_MONEYSCRIPT` for the key the portal credits purchases with and the admin moves currency with. Locally they come from `.env`.

Any other OpenSim setting goes in [opensim/config/overrides.ini](../opensim/config/overrides.ini).


## Build options

- **ARM**: add the repository variable `IMAGE_PLATFORMS` = `linux/amd64,linux/arm64`.
- **.NET 10**: run **Build image** with `dotnet_runtime` = `10.0`.
