$stamp = Get-Date -Format "yyyyMMdd_HHmm"
docker exec founders-carnet-db-1 pg_dump -U founders_carnet -Fc -f /tmp/carnet.dump founders_carnet
docker cp founders-carnet-db-1:/tmp/carnet.dump ".\.backup\carnet_$stamp.dump"
Write-Host "Backup saved: .\.backup\carnet_$stamp.dump"
