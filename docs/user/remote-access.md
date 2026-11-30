# Remote access

For an administrator-configured LAN desktop fleet, **Settings → Connections →
LAN machine links** can send links to approved recipients and collect links
assigned to this machine. Choose one recipient or all ready machines, then create
links. **Sync now** picks up assignments immediately. If automatic pickup has been
enabled, the open desktop app checks every five minutes. Existing connections are
kept, and uncertain pickups pause for review instead of replacing credentials.

Create the fleet on the machine that will approve its members. **Automatic LAN
encryption** offers this machine's local addresses and a separate port; confirm
the address, access scope and pickup schedule once to enable it. That access applies
until the fleet saves a **Machine access** list. Private keys stay in the OS credential store. This does not install system certificates, change
firewall rules or require a VPN. The port must be reachable from your other
machines. An existing HTTPS endpoint is also supported.

**Machine access** sets, once for the whole fleet, what each machine may do on the
others. A **Read only** machine can list and read the other machines' threads,
messages and tasks, but cannot start threads, send messages, stop runs, answer
approvals or questions, or change projects and settings there. Its sidebar marks
those machines **Read only**. Any machine with standard access can change the
list; a read-only machine can only restrict itself. Each machine applies a change
on its next sync and replaces the credentials it gave the affected machine, so
nothing needs approving or relinking; allow about ten minutes. **Machines added
later** covers machines not yet in the list. The first list starts from the access
chosen at setup on the machine that saves it.

Each machine enforces the list itself, for everything the restricted machine and
its agents hold there: its fleet connection, pairing codes it made, and agent
task grants approved through it. A restriction applies to them right away, before
anything is replaced. A machine removed from the fleet can use none of them. If
the shared folder briefly can't be read, each machine keeps applying the last
list it read and takes nothing away until it can read it again.
Agent task grants approved before this version only read while any machine is
restricted, until the machine holding one next renews it, within an hour, which
ties it to that machine. Nothing needs approving again.

The list trusts the fleet's shared folder: anything that can write there can
already join the fleet. It stops a read-only machine through the app, its agents
and its credentials, not software on it that deliberately forges files on the
share. See [LAN machine links](../operations/lan-machine-links.md#machine-access).

Fleet links do not expire. In a shared-folder fleet, each machine replaces the
credential it gave another machine a week before it would expire, or as soon as
that machine is back online if it was away longer, and that machine swaps it in
the same way. Giving out, renewing and withdrawing access keeps running with no
T3 window open. Collecting a link needs the desktop app open; it collects renewals
of links it already has even with automatic pickup off, and as soon as it opens.

Agents on a fleet machine can work on the other fleet machines too. The fleet
links them as [linked environments](#link-another-environment) by itself, at each
machine's **Machine access**: a standard machine's agents get full access, a
read-only machine's agents can only read. Nothing needs turning on or approving.
Links renew themselves, follow access changes within about ten minutes, and go
away when a machine leaves the fleet. Machines link only once the fleet has a
**Machine access** list. If an administrator placed a starting access list on the
shared folder, an updated machine saves it as that list once every enabled machine
has updated, however long that takes; **Machine access** names the ones it waits
for. Otherwise saving access in **Machine access** starts one. To keep one
machine out, add `"fleetLinkedEnvironmentsEnabled": false` to its server
`settings.json`.

On each other machine, join using the owner's verification code. The owner then
compares that machine's code from its own app before approving it. Select approved
members and use **Link both ways**. The shared roster contains discovery metadata;
changing a name or adding a row does not grant access or approve a public key.

After reopening T3, an enabled encrypted endpoint starts automatically with its
existing key, and saved encrypted connections reconnect using their verified peer
identities. No endpoint button or access selection is needed on each restart.
**Pause fleet** pauses linking while preserving established access. **Stop
encrypted endpoint** closes that port and keeps it off across restarts until you
enable it again, without deleting saved keys, connections or grants. If startup
fails, Connections reports it and offers a retry; it never replaces a key or peer
identity automatically. Existing HTTP connections are preserved; protected fleet links never fall
back to plaintext. Install the updated desktop app on each fleet member before
enabling encrypted fleet setup.

Connect a phone, browser, or another desktop app to T3 Code running on a different
machine. That machine must stay running and reachable while you work.

## T3 Connect (recommended)

T3 Connect links your host to your other devices without router port-forwarding.

- **Desktop host**: Open **Settings → Sharing & access**, sign in, and turn on **T3 Connect** (note: closing the desktop app's last window stops its local server—use the [background service](./background-service.md) for unattended access).
- **CLI / headless host**: Run `t3 up` (or `t3 connect` / `t3 up --connect --lan --yes` for non-interactive scripts) and complete the printed sign-in link on any device. Check status with `t3 status [--json]`.
- **Other devices**: Sign in to the same T3 Connect account and pick the environment.

### Approve new devices

By default, any device signed into your T3 Connect account can connect. Turn on **Require approval for new devices** in **Settings → Sharing & access** on the host so new devices must present a short code (valid 10 minutes) that you approve from an existing device or via `t3 auth connect-device approve <code>`. Revoke devices anytime in **Settings → Sharing & access** or `t3 auth connect-device revoke <code>`.

### More machines with T3 Chat

Free T3 Connect accounts can link up to **3 host machines** (phones and browsers don't count). Link a paid T3 Chat account from your account menu → **T3 Chat → Link T3 Chat** to raise the limit to **10** (Pro) or **100** (Premier).

## Pair over a LAN or private network

- **Desktop host**: Enable **Settings → Sharing & access → Network access** (restarts desktop) and create a one-time pairing link.
- **CLI host**: Run `t3 up --lan` (background service) or `t3 serve --lan` (foreground), then run `t3 pair` to generate a QR code / pairing URL (`t3code://pair` opens directly in the desktop app).
- **Hosted web app (`app.t3.codes`)**: Requires an HTTPS endpoint (T3 Connect or Tailscale HTTPS). For plain HTTP on a LAN, open the direct pairing URL in a local browser or pair from the desktop/mobile app. For custom CAs on Android, install the CA certificate in Android security settings.
- **Session lifetime**: Paired devices stay signed in while active; sessions unused for 30 days must re-pair.

### Reach one machine several ways

A machine can have more than one route: LAN, Tailscale, another VPN, a public
URL, SSH, or T3 Connect. Tailscale shares its `100.64.0.0/10` address range with
other VPNs such as Cloudflare WARP, so an address in that range shows as VPN
unless the machine confirms it is on Tailscale. To add a route, choose **Add
route** in the machine's route list, or next to it in the T3 Connect list.
A pairing link for a saved machine is refused when it comes from an address
that machine does not have yet; add that address with **Add route** instead.
Pairing again over an address the machine already has still works. A new route
is placed by speed, in that order, and you can reorder routes at any time.

While connected through T3 Connect or a paired address without a fleet TLS pin,
T3 Code learns the machine's current LAN and Tailscale addresses and adds them
as routes. Pairing once through T3 Connect is enough to use the LAN at home.
When the machine's LAN address changes, for example after it joins another Wi-Fi
network, the learned route follows it. The machine must allow network access for
its LAN address to be learned: **Network access** in the desktop app, or the
[local network](./background-service.md#local-network-access) choice in `t3 up`.
You can reorder a learned route, but not remove it; it
goes away with the route it was learned through, or when the machine stops
reporting that address. [Reset fleet links](../operations/lan-machine-links.md#reset-fleet-links)
keeps a saved fleet connection if a learned route still uses its credential.
If Reset removes a machine's last saved route, reconnect to the machine to
continue using its local drafts.

T3 Code connects over the first route that answers. Away from home, a LAN
address that does not answer is checked briefly and skipped. It is only tried
again, after the other routes, if none of them connect. While connected over a
later route, T3 Code checks the earlier ones when your network changes, when you
return to the app, and every minute, and moves back as soon as one works. A
route whose machine refused this device's sign-in is marked **Sign-in
refused**; pair that address again with **Add route** to use it.

On web and desktop, select the route count under the machine's name in
**Settings → Environments** to see its routes. Drag a route to change the order,
or remove it. On mobile, open the machine under **Settings → Environments** and
choose **Edit**. Signing out of T3 Connect removes only that route; a machine
you can still reach another way stays saved.

Open **Permissions** next to **Routes** in web or desktop, or **Your permissions**
in the mobile route details, to see what your current connection can do on that
environment. For a remote environment, this is in its route details. Permissions
shown there apply only to the route marked **In use**; other routes are not
checked. Direct pairing and T3 Connect have separate sessions and may grant
different permissions.

### Balance new threads across machines

Auto balance is off by default. On web and desktop, enable it in
**Settings → Environments → Load balancing** to automatically choose a machine for
new threads in projects grouped across connected environments. The section
appears once two or more machines are switched on.
Each machine starts at **Normal**. Choose **Prefer** to favor it when it has CPU and
memory available, **Less often** to reduce its share, or **Manual only** to exclude
it from automatic selection. These are preferences, not fixed traffic percentages.
Preferences are saved separately in each client.

The composer checks eligible machines when choosing a draft's environment, then keeps
that choice stable. Choose **Auto balance** again to check current resources, or choose
a specific machine to override it. Choosing a branch or worktree also keeps the draft
on that machine. Existing threads stay where they started. If resource checks are
unavailable or all eligible machines are full, choose a machine manually to continue.
Mobile keeps its manual environment selection.

### Tailscale HTTPS

Join both devices to a tailnet with [MagicDNS and HTTPS certificates](https://tailscale.com/docs/how-to/set-up-https-certificates) enabled (on Linux, grant [operator permission](https://tailscale.com/docs/reference/troubleshooting/linux/linux-operator-permission)).

- **Desktop**: Enable **Settings → Sharing & access → Tailscale HTTPS**.
- **CLI**: Run `t3 serve --tailscale-serve` or `t3 pair --tailscale` (use `--tailscale-serve-port` if 443 is taken; remove with `tailscale serve --https=443 --set-path=/ off`).

### Balance new threads across machines

On web and desktop with 2+ connected machines, enable **Settings → Environments → Load balancing** (per client) to auto-select a host for new threads in shared projects. Set each machine to **Prefer**, **Normal**, **Less often**, or **Manual only**.

## Desktop-managed SSH

In the desktop app, open **Settings → Environments → Add environment → SSH** and enter a host or SSH alias (e.g. `user@example.com`). T3 Code downloads its runtime to `~/.t3/runtime` on the Linux or Apple Silicon macOS host, starts or reuses a server, and manages port forwarding automatically.

- Provider CLIs must be on a non-interactive login shell's `PATH` (check with `ssh user@example.com 'sh -lc "command -v claude codex"'`).
- For 2FA/Duo hosts on macOS/Linux, enable SSH `ControlMaster` in `~/.ssh/config` and open a terminal SSH session first.
- Revoke unused SSH sessions in **Settings → Sharing & access** or `t3 auth session revoke <id>`.

## Browser on a remote environment

Browser tabs belong to the host environment so you and your agents share them from any device.

- **Streaming & local loading**: Web and mobile stream tabs from the host. In the desktop app, tabs you open for a remote environment load locally while routing `localhost` requests to the host over the **preview tunnel** (so element picker and annotations work locally).
- **Port forwarding (desktop)**: Forward any remote host port to your local `localhost` via the thread's **Servers** list or **Forwarded ports** in the command palette (`Cmd/Ctrl-click` forwards and opens in your browser).
- **Open on this device (mobile)**: Tap **Open on this device** on a streamed `localhost` tab or long-press a `localhost` link in chat for native touch scrolling.
- **Disable preview tunnel**: Turn off **Settings → Sharing & access → Preview tunnel** on the host (or via [managed policy](./managed-policy.md#other-capabilities)) to disable port forwarding and **Open on this device** (streamed tabs continue working).
- **Take control**: Click **Take control** before typing into an agent's tab, and release control when done.
- **Local servers**: T3 Code lists listening ports from your terminals and agents as `http://localhost:<port>` (set a script's **Preview URL** for HTTPS or subpaths). Disable discovery with `T3CODE_PORT_DISCOVERY=0`.

### Browser host setup

The first server browser tab downloads ~120 MB headless Chromium (shared with [HTML renders](./html-renders.md)). On Ubuntu 23.10+ or minimal Linux containers, run the one-time setup command on the host:

```sh
sudo t3 browser setup
```

This installs an AppArmor profile for Chrome's sandbox plus missing libraries and fonts. Never run the T3 server as root (Chrome's sandbox rejects root); if sandboxing is impossible on your host, set `T3CODE_SERVER_BROWSER_SANDBOX=0` in the server environment and restart.

## Link another environment

Link two T3 Code machines (beta) so agents on one can launch, message, delegate to, and manage threads on the other.

Linked environments is a beta. Turn it on for both machines in **Settings →
Labs**; on mobile, **Settings → Labs** lists each connected machine. On a
headless server, open its address in a browser and pair to reach its **Settings
→ Labs**, or add `"linkedEnvironmentsEnabled": true` to `settings.json` in its
`userdata` directory, such as `~/.t3/userdata/settings.json`; a running server
picks it up. While it is
off on either machine, agents start nothing over a link between them. A task
already running on the other machine still finishes, and if that machine has it
off, its result arrives once it is back on. On a LAN fleet machine it stays on once
the fleet has a **Machine access** list, and fleet machines are linked for you (see
above); until then, and outside a fleet, the switch decides.

To link manually, choose **Link** under **Settings → Environments → Linked environments** or run
`t3 environment link <address> --pairing-code <code> --access <mode>`. Use **Link several…** or
`--from <file>` for batch linking.

- **Access boundary**: Agents never get more permissions on the target than the link's access level or their own thread mode. Below Full access, linked agents can only modify threads they started and skip project setup scripts.
- **Delegation**: Agents can target a linked machine with `delegate_task`, or ask you to link an unlinked machine via an in-thread approval card.

### Read a linked machine's threads

Open a delegated task or thread link on a linked machine to follow it live (read-only) in the right panel without pairing your client directly. Click **Connect to interact** to pair and take action (one-click if the link has Full access and you can manage access). Files, images, and HTML renders stay on the remote machine until you connect directly.

## Manage or revoke access

Manage pairing links and active client sessions in **Settings → Sharing & access** or via `t3 auth --help`.

- **Scoped tokens**: Pass `--scope <scope>` (repeatable) to `t3 pair`, `t3 auth pairing create`, or `t3 auth session issue` to restrict permissions (e.g. `orchestration:read`, `source-control:write`, `filesystem:read`, `filesystem:write`, `terminal:operate`, `relay:configure`). Re-pair with a fresh link to change an existing client's scopes.
- **Deregister from T3 Connect**: Open your account menu → **T3 Connect → Deregister** (or `t3 connect unlink` / `t3 connect logout` on CLI hosts). Idle tunnels are automatically cleaned up after 5–10 minutes offline and recreated on reconnect (hosts on older versions offline for 7+ days need an update first).
- Treat pairing URLs and codes as passwords—never paste them into logs or screenshots.

## Desktop app as a remote only

Switch off **Settings → Environments → Local environment** in the desktop app to run with no local server, WSL backend, or incoming connections while continuing to drive remote hosts (if a local background service uses the same T3 home, **Open in** still works locally).

## Troubleshooting

See [T3 Connect troubleshooting](./t3-connect-troubleshooting.md) for step-by-step connection diagnostics, and [Outside agents](./outside-agents.md) for MCP connections.
