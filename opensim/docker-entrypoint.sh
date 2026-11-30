#!/bin/sh
set -eu

cd /opt/opensim/bin

log() {
    echo "[entrypoint] $*"
}


# Money Server
#
# The same image runs the DTL/NSL Money Server when `money-server` is the command. It
# keeps balances and transfers in the OpenSim database, in tables it creates itself.

if [ "${1:-}" = "money-server" ]; then
    if [ -z "${MYSQL_PASSWORD:-}" ] || [ -z "${MONEY_SCRIPT_KEY:-}" ]; then
        log "ERROR: MYSQL_PASSWORD and MONEY_SCRIPT_KEY are required" >&2
        exit 1
    fi

    # No ServerCertFilename: plain HTTP, which only the Docker network carries.
    # The Money Server stops on a missing [Startup] section, even an empty one.
    cat > MoneyServer.ini <<EOF
[Startup]

[MySql]
hostname = "${MYSQL_HOST:-db}"
database = "${MYSQL_DATABASE:-opensim}"
username = "${MYSQL_USER:-opensim}"
password = "${MYSQL_PASSWORD}"
port = "3306"
pooling = "true"
MaxConnection = "10"

[MoneyServer]
ServerPort = "8008"
; Currency only comes from purchases.
DefaultBalance = "0"
HGAvatarDefaultBalance = "0"
GuestAvatarDefaultBalance = "0"
; UpdateBalance takes back whatever goes above this cap.
CurrencyMaximum = "2147483647"
EnableAmountZero = "true"
EnableForceTransfer = "true"
; The zero UUID would make every avatar a banker, who can create money.
BankerAvatar = "00000000-0000-0000-0000-000000000001"
; The portal credits purchases and the admin moves currency through SendMoney. The "IP
; address" is only a salt in the access code: a region forwards a caller's own address
; instead, so no caller from the Internet can match it through a region's public SendMoney
; or MoveMoney.
EnableScriptSendMoney = "true"
MoneyScriptAccessKey = "${MONEY_SCRIPT_KEY}"
MoneyScriptIPaddress = "opensim-web"
; The alerts that SendMoney sends to the receiver and the sender. Only the portal and the
; admin pass that check: a purchase, often one a bank confirmed after the viewer gave up, an
; admin's grant, or an admin's removal, which takes from the avatar and gives to no one.
BalanceMessageReceiveMoney = "{0} added to your balance."
BalanceMessageSendMoney = "{0} taken from your balance."
EOF

    log "Money Server on port 8008"
    exec dotnet MoneyServer.dll
fi


# Gate
#
# The same image runs HAProxy when `gate` is the command, in front of the simulator's HTTP
# port, which it publishes in the simulator's place. OpenSim serves two things on that port
# to anyone: its profile service, which reads and writes any avatar's profile, notes and
# e-mail address without asking who calls, and the viewer login, which takes any number of
# passwords (0.9.3.0 has its own limit commented out).

if [ "${1:-}" = "gate" ]; then
    # HAProxy fills in ${OPENSIM_PORT} itself.
    cat > gate.cfg <<'EOF'
global
    log stdout format raw local0

defaults
    mode http
    log global
    option httplog
    option dontlognull
    # Only what the gate refuses, and errors.
    option dontlog-normal
    timeout connect 5s
    timeout http-request 30s
    # Viewers hold their event queue request open for a while.
    timeout client 5m
    timeout server 5m

# Docker's own DNS: the simulator's address changes when its container is recreated.
resolvers docker
    nameserver dns 127.0.0.11:53

frontend grid
    bind ":${OPENSIM_PORT}"

    # The viewer's address for the simulator's log, whatever the request claimed
    # (HasProxy in overrides.ini).
    http-request set-header X-Forwarded-For %[src]

    # The profile service is JSON-RPC, told by its content type alone. Only the simulator
    # calls it, over its own loopback (ProfileServiceURL in overrides.ini).
    http-request deny deny_status 403 if { req.hdr(content-type) -m sub -i json-rpc }

    # Logins are requests for "/", XML-RPC or LLSD. OpenSim reads the path through .NET's
    # Uri, which also makes "/" of "/a/..", "/%2e", a backslash or a Host holding "/?": a
    # request counts as one for "/" unless its path plainly starts with a name and holds
    # none of these.
    acl named path -m reg '^/[A-Za-z0-9_-]'
    acl twisted path -m sub /. '\'
    acl twisted path -m sub -i %2e %5c
    acl twisted req.hdr(host) -m reg '[^][A-Za-z0-9._:-]'
    # The Money Server calls the regions back through the public address, from the Docker
    # network.
    acl inside src 127.0.0.0/8 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 ::1 fc00::/7

    # 20 in 15 minutes for an address, an IPv6 /64 counting as one: the portal's own limit.
    stick-table type ipv6 size 100k expire 15m store http_req_rate(15m)
    http-request track-sc0 src,ipmask(32,64) if !named !inside || twisted !inside
    http-request deny deny_status 429 if { sc_http_req_rate(0) gt 20 }

    default_backend simulator

backend simulator
    server simulator "opensim:${OPENSIM_PORT}" resolvers docker init-addr last,libc,none
EOF

    log "Gate on port ${OPENSIM_PORT:-9000}, in front of opensim"
    exec haproxy -db -f gate.cfg
fi


# OpenSim reads these through ${Environment|...} in config/overrides.ini.

export OPENSIM_PUBLIC_HOST="${OPENSIM_PUBLIC_HOST:-127.0.0.1}"
export OPENSIM_PORT="${OPENSIM_PORT:-9000}"
export OPENSIM_GRID_NAME="${OPENSIM_GRID_NAME:-My OpenSim}"
export OPENSIM_GRID_NICK="${OPENSIM_GRID_NICK:-myopensim}"
export OPENSIM_WELCOME="${OPENSIM_WELCOME:-Welcome!}"
export OPENSIM_PHYSICS="${OPENSIM_PHYSICS:-BulletSim}"
export OPENSIM_ESTATE_NAME="${OPENSIM_ESTATE_NAME:-My Estate}"
export OPENSIM_OWNER_FIRSTNAME="${OPENSIM_OWNER_FIRSTNAME:-Admin}"
export OPENSIM_OWNER_LASTNAME="${OPENSIM_OWNER_LASTNAME:-Opensim}"
export OPENSIM_OWNER_EMAIL="${OPENSIM_OWNER_EMAIL:-admin@example.com}"
export MYSQL_HOST="${MYSQL_HOST:-db}"
export MYSQL_DATABASE="${MYSQL_DATABASE:-opensim}"
export MYSQL_USER="${MYSQL_USER:-opensim}"

if [ -z "${OPENSIM_OWNER_PASSWORD:-}" ] || [ -z "${MYSQL_PASSWORD:-}" ]; then
    log "ERROR: OPENSIM_OWNER_PASSWORD and MYSQL_PASSWORD are required" >&2
    exit 1
fi

log "OpenSim ${OPENSIM_VERSION:-?} ($(cut -c1-7 OPENSIM_COMMIT 2>/dev/null)) on .NET ${DOTNET_RUNTIME:-?}, port ${OPENSIM_PORT}"


# Architecture

if [ "${OPENSIM_HYPERGRID:-false}" = "true" ]; then
    ARCH="StandaloneHypergrid.ini"
    cat > config/hypergrid.ini <<'EOF'
[Hypergrid]
    HomeURI = "${Const|BaseURL}:${Const|PublicPort}"
    GatekeeperURI = "${Const|BaseURL}:${Const|PublicPort}"
EOF
else
    ARCH="Standalone.ini"
    rm -f config/hypergrid.ini
fi

sed -i "s|^\s*Include-Architecture\s*=.*|    Include-Architecture = \"config-include/${ARCH}\"|" OpenSim.ini
log "Architecture: ${ARCH}"


# Economy
#
# With OPENSIM_MONEY_SERVER, the DTL/NSL module replaces the default one, which keeps
# every balance at zero. Viewers buy currency at OPENSIM_ECONOMY_URL (the portal), never
# at the Money Server: its own buyCurrency hands out money without a payment.

if [ -n "${OPENSIM_MONEY_SERVER:-}" ]; then
    ECONOMY_URL="${OPENSIM_ECONOMY_URL:-}"
    # Viewers append "currency.php" to it.
    case "${ECONOMY_URL}" in
        ""|*/) ;;
        *) ECONOMY_URL="${ECONOMY_URL}/" ;;
    esac

    cat > config/money.ini <<EOF
[Economy]
    EconomyModule = DTLNSLMoneyModule
    CurrencyServer = "${OPENSIM_MONEY_SERVER}"
    SellEnabled = true

[GridInfoService]
    economy = "${ECONOMY_URL}"
EOF
    log "Economy: Money Server at ${OPENSIM_MONEY_SERVER}, viewers buy at ${ECONOMY_URL:-nowhere}"
else
    rm -f config/money.ini
    log "Economy: none, every balance stays at zero"
fi


# RemoteAdmin
#
# With OPENSIM_REMOTE_ADMIN_PASSWORD, the admin manages regions over XML-RPC on port 9500, a
# server of its own that no compose publishes: only the Docker network reaches it. Port 0
# would put it on the grid's public port. No access_ip_addresses: container addresses change
# at each recreate.

if [ -n "${OPENSIM_REMOTE_ADMIN_PASSWORD:-}" ]; then
    cat > config/remoteadmin.ini <<EOF
[RemoteAdmin]
    enabled = true
    port = 9500
    access_password = "${OPENSIM_REMOTE_ADMIN_PASSWORD}"
    enabled_methods = admin_region_query|admin_restart|admin_broadcast|admin_get_agents|admin_save_oar|admin_console_command|admin_create_region|admin_delete_region
EOF
    log "RemoteAdmin: on port 9500, for the Docker network"
else
    rm -f config/remoteadmin.ini
    log "RemoteAdmin: off"
fi


# Regions
#
# Created once, on an empty volume. The RegionUUID must never change:
# it links the region to its objects in the database.

if ! ls Regions/*.ini >/dev/null 2>&1; then
    REGION_NAME="${OPENSIM_REGION_NAME:-My Region}"
    REGION_UUID="$(uuidgen)"

    cat > Regions/Regions.ini <<EOF
; One section per region. Each region needs its own InternalPort (UDP).

[${REGION_NAME}]
RegionUUID = ${REGION_UUID}
Location = ${OPENSIM_REGION_LOCATION:-1000,1000}
InternalAddress = 0.0.0.0
InternalPort = ${OPENSIM_PORT}
AllowAlternatePorts = False
ExternalHostName = ${OPENSIM_PUBLIC_HOST}
SizeX = ${OPENSIM_REGION_SIZE:-256}
SizeY = ${OPENSIM_REGION_SIZE:-256}
SizeZ = 4096
EOF

    log "Region created: ${REGION_NAME} (${REGION_UUID})"
else
    log "Regions kept: $(ls Regions/*.ini | tr '\n' ' ')"
fi

# OPENSIM_PUBLIC_HOST wins over whatever the region files say, so a host
# change only needs a restart.
sed -i "s|^\s*ExternalHostName\s*=.*|ExternalHostName = ${OPENSIM_PUBLIC_HOST}|" Regions/*.ini


exec "$@"
