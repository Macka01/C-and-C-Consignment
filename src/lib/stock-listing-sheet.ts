import ExcelJS from "exceljs";
import { compareListingRows, stockListingFilename, type StockListing } from "@/lib/stock-listing";

export type StockListingSheetFormat = "csv" | "xlsx";

export const STOCK_LISTING_SHEET_HEADERS = [
  "Consignee Product Code",
  "Product Name",
  "Product Price",
  "Quantity on Hand",
] as const;

export function stockListingSheetFormat(value: string | null | undefined): StockListingSheetFormat | null {
  return value === "csv" || value === "xlsx" ? value : null;
}

export function stockListingSheetFilename(storeName: string, reportDateIso: string, format: StockListingSheetFormat) {
  return stockListingFilename(storeName, reportDateIso, format);
}

type SheetCell = string | number;

/** One ungrouped list by consignee code. Blank codes sort last, then product name. */
export function stockListingSheetRows(listing: StockListing): SheetCell[][] {
  const rows = [...listing.rows].sort(compareListingRows);
  return [
    ...rows.map((row) => [row.consigneeCode, row.productName, row.price, row.quantityOnHand] as SheetCell[]),
    ["", "Total Quantity", "", listing.totalQuantity],
  ];
}

function csvCell(value: SheetCell) {
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function csvLine(cells: SheetCell[]) {
  return cells.map(csvCell).join(",");
}

export function buildStockListingCsv(listing: StockListing) {
  const lines = [
    listing.title,
    csvLine(["Store", listing.storeName]),
    csvLine(["Date of report", listing.reportDate]),
    "",
    csvLine([...STOCK_LISTING_SHEET_HEADERS]),
    ...stockListingSheetRows(listing).map(csvLine),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export async function buildStockListingXlsx(listing: StockListing) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Stock listing");
  sheet.addRow([listing.title]);
  sheet.addRow(["Store", listing.storeName]);
  sheet.addRow(["Date of report", listing.reportDate]);
  sheet.addRow([]);
  const header = sheet.addRow([...STOCK_LISTING_SHEET_HEADERS]);
  header.font = { bold: true };
  for (const cells of stockListingSheetRows(listing)) {
    const row = sheet.addRow(cells);
    const price = row.getCell(3);
    const quantity = row.getCell(4);
    if (typeof price.value === "number") price.numFmt = "0.##";
    if (typeof quantity.value === "number") quantity.numFmt = "0";
  }
  sheet.getColumn(1).width = 28;
  sheet.getColumn(2).width = 42;
  sheet.getColumn(3).width = 16;
  sheet.getColumn(4).width = 20;
  const buffer = await book.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
