/**
 * Tai lai du lieu so nha that cua Ha Noi tu OpenStreetMap -> backend/data/osm-addresses.json
 * Chay: update-addresses.bat (hoac: cd backend && npm run osm:addresses). Mat vai phut.
 * Backend dang chay tu nap lai file moi (kiem tra moi phut), khong can khoi dong lai.
 */
import { downloadOsmAddresses } from '../src/services/address/osmAddressDownload';
import { ADDRESS_FILE } from '../src/services/address/addressIndex.service';

downloadOsmAddresses(ADDRESS_FILE).catch((e) => {
  console.error('LOI:', e.message);
  process.exit(1);
});
