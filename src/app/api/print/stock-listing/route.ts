import { HttpError } from "@/lib/errors";
import { fail, json, live } from "@/lib/handlers";
import { loadStockListing } from "@/lib/load-stock-listing";
import { buildStockListingEmail } from "@/lib/listing-email";
import { stockListingFilename, stockListingSort } from "@/lib/stock-listing";
import { buildStockListingPdf } from "@/lib/stock-listing-pdf";
import {
  buildStockListingCsv,
  buildStockListingXlsx,
  stockListingSheetFilename,
  stockListingSheetFormat,
} from "@/lib/stock-listing-sheet";
import { positiveId } from "@/lib/validate";

function attachment(body: BodyInit, type: string, filename: string) {
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: Request) {
  try {
    await live();
    const url = new URL(request.url);
    const raw = url.searchParams.get("storeId");
    if (!raw) throw new HttpError("Choose a store.", 400);
    const storeId = positiveId(raw, "Store");
    const format = url.searchParams.get("format");
    const sheet = stockListingSheetFormat(format);
    const listing = await loadStockListing(storeId, sheet ? "code" : stockListingSort(url.searchParams.get("sort")));
    if (format === "json") {
      return json(listing);
    }
    if (sheet === "csv") {
      const filename = stockListingSheetFilename(listing.storeName, listing.reportDateIso, "csv");
      return attachment(buildStockListingCsv(listing), "text/csv; charset=utf-8", filename);
    }
    if (sheet === "xlsx") {
      const filename = stockListingSheetFilename(listing.storeName, listing.reportDateIso, "xlsx");
      const bytes = await buildStockListingXlsx(listing);
      return attachment(
        new Uint8Array(bytes),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename,
      );
    }
    const pdf = await buildStockListingPdf(listing);
    if (format === "eml") {
      const email = buildStockListingEmail(listing, pdf);
      return attachment(new Uint8Array(email.bytes), email.mimeType, email.filename);
    }
    const filename = stockListingFilename(listing.storeName, listing.reportDateIso);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Stock listing failed.", error);
    return fail(error);
  }
}
