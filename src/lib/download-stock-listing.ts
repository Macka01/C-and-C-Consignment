import { downloadFile, filenameFromDisposition } from "@/lib/share-pdf";

export type StockListingDownloadFormat = "csv" | "xlsx";

const SHEET_TYPE: Record<StockListingDownloadFormat, string> = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export async function downloadStockListingSheet(storeId: string, format: StockListingDownloadFormat) {
  const params = new URLSearchParams({ storeId, format });
  const response = await fetch(`/api/print/stock-listing?${params.toString()}`);
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "The spreadsheet could not be created.");
  }
  const blob = await response.blob();
  const fallback = format === "xlsx" ? "consignment-stock-listing.xlsx" : "consignment-stock-listing.csv";
  const filename = filenameFromDisposition(response.headers.get("content-disposition")) ?? fallback;
  downloadFile(new File([blob], filename, { type: blob.type || SHEET_TYPE[format] }));
  return filename;
}
