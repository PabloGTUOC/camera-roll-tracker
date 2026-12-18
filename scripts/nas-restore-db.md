# Camera Roll Tracker — Database Backup & Restore Guide

The backup script is installed on the NAS at `/root/bin/nas-backup-db.sh` and runs weekly (Sunday at 03:00) via **OpenMediaVault → System → Scheduled Tasks**.

## Backup Locations
- **Primary**: `/srv/dev-disk-by-uuid-cccff270-64d8-4abd-bd78-a4bfdea7493b/docker-data/camera-roll-tracker/backups`
- **Secondary (NFS)**: `/srv/remotemount/MyCloudNAS/camera-roll-tracker-backups`
- **Log file**: `/var/log/camera-roll-backup.log`

## 1. List Available Backups
```bash
ls -lh /srv/dev-disk-by-uuid-cccff270-64d8-4abd-bd78-a4bfdea7493b/docker-data/camera-roll-tracker/backups
```

## 2. Take a Fresh Backup Before Restoring
> **Warning:** Restoring a backup **replaces all current data** in `camera_roll_tracker`. Always take a fresh backup first so you can roll back if needed.

```bash
/root/bin/nas-backup-db.sh
```

## 3. Restore a Backup
Replace `FILE` with the full path to the `.sql.gz` backup you want to restore:

```bash
gunzip -c FILE | docker exec -i camera-roll-db sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD"'
```

Example:
```bash
gunzip -c /srv/dev-disk-by-uuid-cccff270-64d8-4abd-bd78-a4bfdea7493b/docker-data/camera-roll-tracker/backups/camera_roll_tracker-20261218-030000.sql.gz \
  | docker exec -i camera-roll-db sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD"'
```
