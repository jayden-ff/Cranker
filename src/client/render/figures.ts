import { clearKits } from './attachments';
import { clearFighters } from './fighter';
import { clearGuns } from './guns';

/** Nach einem Wechsel der Formqualität neu bauen lassen */
export function clearShapes() { clearKits(); clearGuns(); clearFighters(); }
