"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/feedback";
import { Field, NativeSelect } from "@/components/fields";
import { downloadStockListingSheet, type StockListingDownloadFormat } from "@/lib/download-stock-listing";
import { stockListingSort, type StockListingSort } from "@/lib/stock-listing";
import { useResource } from "@/lib/use-resource";
import type { Store } from "@/lib/types";

export function ReportsPage() {
  const router = useRouter();
  const stores = useResource<Store[]>("/api/stores");
  const [storeId, setStoreId] = useState("");
  const [sort, setSort] = useState<StockListingSort>("group");
  const [sheet, setSheet] = useState<StockListingDownloadFormat>("csv");
  const [savingSheet, setSavingSheet] = useState(false);
  const selected = storeId || (stores.data?.[0] ? String(stores.data[0].id) : "");
  const listingPath = selected
    ? `/reports/listing?${new URLSearchParams({
        storeId: selected,
        ...(sort === "code" ? { sort } : {}),
      }).toString()}`
    : "";

  async function saveSpreadsheet() {
    if (!selected) return;
    setSavingSheet(true);
    try {
      await downloadStockListingSheet(selected, sheet);
      toast.success(sheet === "xlsx" ? "Excel file saved to Downloads." : "CSV saved to Downloads.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The spreadsheet could not be saved.");
    } finally {
      setSavingSheet(false);
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Print and analyse"
        title="Reports"
        lede="Run a printable listing when you need it. The listing has Print, Email, and Save PDF — the Mac Mini and iPad cannot print from a raw PDF tab. Save spreadsheet downloads CSV or Excel from this page. Photos and period sheets from the shops stay under Consignee Documents."
      />
      {stores.loading && !stores.data ? <LoadingBlock label="Loading stores…" /> : null}
      {stores.error && !stores.data ? <ErrorBlock message={stores.error} onRetry={() => void stores.reload()} /> : null}
      {stores.data ? (
        <Card>
          <CardHeader>
            <CardTitle>Consignment Stock Listing</CardTitle>
            <CardDescription>
              Same products as that store’s Stock tab: on hand now, or a prior sale or transfer there. Product type
              keeps Shopify type headings, with consignee product code order inside each type. Consignee code is one
              ungrouped list. Each row is name, consignee product code, product price, and quantity on hand, with total
              quantity at the bottom. Run report and Print or email both open the listing. Use Print for the printer
              dialog, Email for a Mail draft with the PDF attached, or Save PDF. Save spreadsheet downloads this store
              as CSV or Excel: one list by consignee code, with no product-type groups. The tracker does not send email
              itself.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Store" htmlFor="listing-store">
                <NativeSelect
                  id="listing-store"
                  value={selected}
                  onChange={(event) => setStoreId(event.target.value)}
                  disabled={!stores.data.length}
                >
                  {stores.data.length === 0 ? <option value="">No stores yet</option> : null}
                  {stores.data.map((store) => (
                    <option key={store.id} value={store.id}>
                      {store.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Sort" htmlFor="listing-sort">
                <NativeSelect
                  id="listing-sort"
                  value={sort}
                  onChange={(event) => setSort(stockListingSort(event.target.value))}
                  disabled={!stores.data.length}
                >
                  <option value="group">Product type</option>
                  <option value="code">Consignee code (ungrouped)</option>
                </NativeSelect>
              </Field>
              <Field label="Spreadsheet" htmlFor="listing-sheet">
                <NativeSelect
                  id="listing-sheet"
                  value={sheet}
                  onChange={(event) => setSheet(event.target.value === "xlsx" ? "xlsx" : "csv")}
                  disabled={!stores.data.length || savingSheet}
                >
                  <option value="csv">CSV</option>
                  <option value="xlsx">Excel</option>
                </NativeSelect>
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="h-10" disabled={!selected} onClick={() => listingPath && router.push(listingPath)}>
                Run report
              </Button>
              <Button
                className="h-10"
                variant="outline"
                disabled={!selected}
                onClick={() => listingPath && router.push(listingPath)}
              >
                Print or email
              </Button>
              <Button
                className="h-10"
                variant="outline"
                disabled={!selected || savingSheet}
                onClick={() => void saveSpreadsheet()}
              >
                {savingSheet ? "Saving…" : "Save spreadsheet"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
