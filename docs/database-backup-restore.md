# Database Backup and Restore (Docker / PostgreSQL)

## Backup

Run `.\backup-db.ps1` from the repository root before any Docker update or reset, and after adding real data:

```powershell
.\backup-db.ps1
```

Dumps are saved under `.\.backup\` (for example, `.\.backup\carnet_20261208_0021.dump`).

Occasionally copy the latest `.dump` file somewhere outside the project (such as OneDrive or a USB drive) for safekeeping.

## Restore

If the database is deleted or needs to be restored from a dump, copy the dump into the database container and run `pg_restore` (replace `carnet_20261208_0021.dump` with the filename of the dump you want to restore):

```powershell
docker cp .\.backup\carnet_20261208_0021.dump founders-carnet-db-1:/tmp/restore.dump
docker exec founders-carnet-db-1 pg_restore -U founders_carnet -d founders_carnet --clean --if-exists /tmp/restore.dump
```
