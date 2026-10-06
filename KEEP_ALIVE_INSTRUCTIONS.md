# Supabase Keep-Alive

The script uses the project URL and anon key from `.env` to make a read-only request for one product every 30 minutes. It does not modify database data. This may reduce inactivity risk, but Supabase can still pause free projects that it considers low-activity.

## Verify the Connection

From this project directory, run:

```powershell
node keep-alive.js --once
```

Look for `Supabase read successful: HTTP 200`. Any other status or a DNS/network error means the read did not succeed.

## Run with PM2

Start the script from this project directory and save the process list:

```powershell
pm2 start .\keep-alive.js --name supabase-keep-alive
pm2 save
```

Useful commands:

```powershell
pm2 status
pm2 logs supabase-keep-alive
pm2 restart supabase-keep-alive
pm2 delete supabase-keep-alive
```

After PM2 starts, `pm2 resurrect` restores the saved process list. On Windows, configure PM2 to start at login/boot separately if needed.

## Configure the Interval

Pass a positive number of minutes; the default is 30:

```powershell
node keep-alive.js 60
```

The project URL and anon key are loaded from this directory's `.env`. Do not put a service-role key in this script.
