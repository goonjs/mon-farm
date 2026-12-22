import { Redirect } from 'expo-router';

/** /v2/sales was the sale list; it is now /v2/reports (E05-S06 SH-0). Kept for old links and back paths. */
export default function OldSaleList() {
  return <Redirect href="/v2/reports" />;
}
