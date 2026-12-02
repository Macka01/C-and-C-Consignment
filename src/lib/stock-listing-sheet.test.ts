import assert from "node:assert/strict";
import { describe, it } from "node:test";
import ExcelJS from "exceljs";
import { buildStockListing } from "./stock-listing.ts";
import {
  buildStockListingCsv,
  buildStockListingXlsx,
  stockListingSheetFilename,
  stockListingSheetRows,
} from "./stock-listing-sheet.ts";
import type { StockLine } from "./types.ts";

function line(partial: Partial<StockLine> & Pick<StockLine, "productName" | "quantity">): StockLine {
  return {
    id: 1,
    storeId: 1,
    productId: 1,
    consigneeCode: "HLB-MUG-KH",
    productGroup: "Flax ceramics",
    description: "",
    retailPrice: 18,
    imageUrl: null,
    shopifyQtyOnHand: null,
    variance: null,
    shopifyMatch: "matched",
    transferredIn: 0,
    transferredOut: 0,
    sales: 0,
    ...partial,
  };
}

const harbour = buildStockListing(
  "Harbour Linen",
  "2026-10-19",
  [
    line({ productName: "Flax Mug — Khaki", consigneeCode: "HLB-MUG-KH", quantity: 3 }),
    line({ productName: "Loose stem", productGroup: "", consigneeCode: "", quantity: 1 }),
    line({
      productName: "Everyday Bowl — Speckle Grey",
      productGroup: "Handmade",
      consigneeCode: "HLB-BOWL-SG",
      quantity: 5,
    }),
    line({ productName: "Uncoded flax platter", consigneeCode: "", quantity: 2 }),
    line({ productName: "Flax Serve Bowl — Duck Egg", consigneeCode: "hlb-bowl-de", quantity: 2 }),
  ],
  "group",
);

describe("stock listing spreadsheet", () => {
  it("lists every product by consignee code, with blank codes last", () => {
    assert.deepEqual(
      stockListingSheetRows(harbour).map((row) => [row[0], row[1], row[3]]),
      [
        ["hlb-bowl-de", "Flax Serve Bowl - Duck Egg", 2],
        ["HLB-BOWL-SG", "Everyday Bowl - Speckle Grey", 5],
        ["HLB-MUG-KH", "Flax Mug - Khaki", 3],
        ["", "Loose stem", 1],
        ["", "Uncoded flax platter", 2],
        ["", "Total Quantity", 13],
      ],
    );
  });

  it("writes a CSV with a BOM, quoted commas, and the total row", () => {
    const listing = buildStockListing("A, B Shop", "2026-10-19", [
      line({ productName: 'Bowl, 8" wide', consigneeCode: "HLB-QUOTE", quantity: 4, retailPrice: 12.5 }),
    ]);
    const csv = buildStockListingCsv(listing);
    assert.equal(csv.startsWith("\uFEFF"), true);
    assert.equal(
      csv,
      [
        "\uFEFFConsignment Stock Listing",
        'Store,"A, B Shop"',
        "Date of report,19 Oct 2026",
        "",
        "Consignee Product Code,Product Name,Product Price,Quantity on Hand",
        'HLB-QUOTE,"Bowl, 8"" wide",12.5,4',
        ",Total Quantity,,4",
        "",
      ].join("\r\n"),
    );
    assert.equal(csv.includes("Product Type"), false);
    assert.equal(csv.includes("Flax ceramics"), false);
  });

  it("names the file from the store, the report date, and the format", () => {
    assert.equal(
      stockListingSheetFilename("Harbour Linen", "2026-10-19", "csv"),
      "consignment-stock-listing-harbour-linen-2026-10-19.csv",
    );
    assert.equal(
      stockListingSheetFilename("Harbour Linen", "2026-10-19", "xlsx"),
      "consignment-stock-listing-harbour-linen-2026-10-19.xlsx",
    );
  });

  it("writes the same rows to an Excel worksheet", async () => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await buildStockListingXlsx(harbour));
    const sheet = book.getWorksheet("Stock listing");
    assert.ok(sheet);
    const cells = (rowNumber: number) =>
      [1, 2, 3, 4].map((column) => {
        const value = sheet.getRow(rowNumber).getCell(column).value;
        return value == null ? "" : value;
      });
    assert.deepEqual(cells(1), ["Consignment Stock Listing", "", "", ""]);
    assert.deepEqual(cells(2), ["Store", "Harbour Linen", "", ""]);
    assert.deepEqual(cells(3), ["Date of report", "19 Oct 2026", "", ""]);
    assert.deepEqual(cells(5), ["Consignee Product Code", "Product Name", "Product Price", "Quantity on Hand"]);
    assert.deepEqual(cells(6), ["hlb-bowl-de", "Flax Serve Bowl - Duck Egg", 18, 2]);
    assert.deepEqual(cells(10), ["", "Uncoded flax platter", 18, 2]);
    assert.deepEqual(cells(11), ["", "Total Quantity", "", 13]);
  });
});
