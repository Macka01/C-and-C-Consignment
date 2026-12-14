import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ShopifyInventoryItem } from "./shopify-match.ts";

function item(
  variant: string,
  sku: string,
  title: string,
  productType: string,
  productStatus: string,
  onHand: number,
): ShopifyInventoryItem {
  return {
    variantId: `gid://shopify/ProductVariant/${variant}`,
    sku,
    title,
    variantTitle: null,
    displayName: title,
    productType,
    productStatus,
    description: null,
    price: 10,
    onHand,
  };
}

describe("shopify catalog filter", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cotton-clay-shopify-filter-"));

  before(async () => {
    process.env.CONSIGNMENT_DATA_DIR = dir;
    process.env.CONSIGNMENT_SEED = "0";
    const { resetDb } = await import("./db.ts");
    resetDb();
  });

  after(async () => {
    const { resetDb } = await import("./db.ts");
    resetDb();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("keeps active products and hides discontinued or draft ones", async () => {
    const { getDb } = await import("./db.ts");
    const { applyShopifyFeed } = await import("./shopify-sync.ts");
    const { listProducts, listStock } = await import("./data.ts");
    const db = getDb();
    const now = "2026-10-21T00:00:00.000Z";
    const storeId = Number(
      db
        .prepare(
          `INSERT INTO stores (name, address, phone, contact_name, rent_amount, commission_rate, created_at, updated_at)
           VALUES ('Harbour Linen', '', '', '', NULL, NULL, ?, ?)`,
        )
        .run(now, now).lastInsertRowid,
    );
    const draftId = Number(
      db
        .prepare(
          `INSERT INTO products (product_group, name, description, retail_price, shopify_variant_id, created_at, updated_at)
           VALUES ('Mug', 'Draft Mug', '', 12, 'gid://shopify/ProductVariant/3', ?, ?)`,
        )
        .run(now, now).lastInsertRowid,
    );
    db.prepare(`INSERT INTO store_stock (store_id, product_id, consignee_code, quantity) VALUES (?, ?, 'HL-DRAFT', 3)`).run(
      storeId,
      draftId,
    );

    applyShopifyFeed({
      locations: [
        {
          locationId: "gid://shopify/Location/1",
          locationName: "Harbour Linen",
          items: [
            item("1", "BOWL", "Serve Bowl", "Bowl", "ACTIVE", 4),
            item("2", "OLD", "Old Vase", "Discontinued", "ACTIVE", 2),
            item("3", "DRAFT", "Draft Mug", "Mug", "DRAFT", 3),
            item("4", "ARCH", "Archived Plate", "Plate", "ARCHIVED", 1),
          ],
        },
      ],
      orders: [
        {
          id: "gid://shopify/LineItem/9",
          orderName: "#9",
          createdAt: "2026-10-20T00:00:00.000Z",
          cancelled: false,
          locationName: "Harbour Linen",
          quantity: 1,
          unitPrice: 10,
          product: {
            variantId: "gid://shopify/ProductVariant/9",
            sku: "GONE",
            name: "Discontinued Bowl",
            productGroup: "discontinued",
            productStatus: "ACTIVE",
            description: "",
            retailPrice: 10,
            imageUrl: null,
          },
        },
      ],
      transfers: [],
    });

    assert.deepEqual(
      listProducts()
        .map((product) => product.name)
        .sort(),
      ["Archived Plate", "Serve Bowl"],
    );
    assert.deepEqual(
      listStock(storeId)
        .map((line) => line.productName)
        .sort(),
      ["Archived Plate", "Serve Bowl"],
    );
    const kept = db.prepare(`SELECT consignee_code, quantity FROM store_stock WHERE product_id = ?`).get(draftId) as {
      consignee_code: string;
      quantity: number;
    };
    assert.deepEqual(kept, { consignee_code: "HL-DRAFT", quantity: 3 });
    assert.equal(
      (db.prepare(`SELECT catalog_excluded AS n FROM products WHERE id = ?`).get(draftId) as { n: number }).n,
      1,
    );
    assert.equal(db.prepare(`SELECT id FROM products WHERE name = 'Old Vase'`).get(), undefined);
    assert.equal(db.prepare(`SELECT id FROM products WHERE name = 'Discontinued Bowl'`).get(), undefined);

    applyShopifyFeed({
      locations: [
        {
          locationId: "gid://shopify/Location/1",
          locationName: "Harbour Linen",
          items: [item("3", "DRAFT", "Draft Mug", "Mug", "ACTIVE", 6)],
        },
      ],
      orders: [],
      transfers: [],
    });

    assert.equal(listProducts().some((product) => product.name === "Draft Mug"), true);
    assert.equal(
      (db.prepare(`SELECT catalog_excluded AS n FROM products WHERE id = ?`).get(draftId) as { n: number }).n,
      0,
    );
    assert.equal(
      (db.prepare(`SELECT quantity FROM store_stock WHERE product_id = ?`).get(draftId) as { quantity: number }).quantity,
      6,
    );
  });

  it("puts Active zero-qty variants in the catalog without a store shelf", async () => {
    const { getDb } = await import("./db.ts");
    const { applyShopifyFeed } = await import("./shopify-sync.ts");
    const { listProducts, listStock } = await import("./data.ts");
    const db = getDb();
    const now = "2026-10-22T00:00:00.000Z";
    const storeId = Number(
      db
        .prepare(
          `INSERT INTO stores (name, address, phone, contact_name, rent_amount, commission_rate, created_at, updated_at)
           VALUES ('Harbour Linen', '', '', '', NULL, NULL, ?, ?)`,
        )
        .run(now, now).lastInsertRowid,
    );

    applyShopifyFeed({
      locations: [
        {
          locationId: "gid://shopify/Location/warehouse",
          locationName: "63 Ferndale St",
          items: [
            {
              variantId: "gid://shopify/ProductVariant/heart-large",
              sku: "HEART-LG",
              title: 'Handmade Ceramic Heart - "our grandchildren"',
              variantTitle: "Large",
              displayName: 'Handmade Ceramic Heart - "our grandchildren" - Large',
              productType: "Handmade",
              productStatus: "ACTIVE",
              description: null,
              price: 28,
              onHand: 0,
              imageUrl: "https://cdn.shopify.com/heart-large.jpg",
            },
          ],
        },
        {
          locationId: "gid://shopify/Location/1",
          locationName: "Harbour Linen",
          items: [
            item("heart-small", "HEART-SM", 'Handmade Ceramic Heart - "our grandchildren" - Small', "Handmade", "ACTIVE", 2),
            {
              variantId: "gid://shopify/ProductVariant/heart-large",
              sku: "HEART-LG",
              title: 'Handmade Ceramic Heart - "our grandchildren"',
              variantTitle: "Large",
              displayName: 'Handmade Ceramic Heart - "our grandchildren" - Large',
              productType: "Handmade",
              productStatus: "ACTIVE",
              description: null,
              price: 28,
              onHand: 0,
            },
          ],
        },
      ],
      orders: [],
      transfers: [],
    });

    const catalog = listProducts().map((product) => product.name).sort();
    assert.ok(
      catalog.some((name) => name.includes("Large")),
      `expected Large in catalog, got ${JSON.stringify(catalog)}`,
    );
    assert.ok(
      catalog.some((name) => name.includes("Small")),
      `expected Small in catalog, got ${JSON.stringify(catalog)}`,
    );
    assert.deepEqual(
      listStock(storeId).map((line) => line.productName),
      ['Handmade Ceramic Heart - "our grandchildren" - Small'],
    );
    const largeShelves = (
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM store_stock st
           JOIN products p ON p.id = st.product_id
           WHERE st.store_id = ? AND p.shopify_variant_id = 'gid://shopify/ProductVariant/heart-large'`,
        )
        .get(storeId) as { n: number }
    ).n;
    assert.equal(largeShelves, 0);
  });

  it("replaces a stored price with the current Shopify price", async () => {
    const { getDb } = await import("./db.ts");
    const { applyShopifyFeed } = await import("./shopify-sync.ts");
    const db = getDb();
    const now = "2026-10-23T00:00:00.000Z";
    const storeId = Number(
      db
        .prepare(
          `INSERT INTO stores (name, address, phone, contact_name, rent_amount, commission_rate, created_at, updated_at)
           VALUES ('Love Local', '', '', '', NULL, NULL, ?, ?)`,
        )
        .run(now, now).lastInsertRowid,
    );
    const productId = Number(
      db
        .prepare(
          `INSERT INTO products (product_group, name, description, retail_price, shopify_variant_id, created_at, updated_at)
           VALUES ('Mug', 'Flax Mug', '', 18, 'gid://shopify/ProductVariant/price-mug', ?, ?)`,
        )
        .run(now, now).lastInsertRowid,
    );
    db.prepare(`INSERT INTO store_stock (store_id, product_id, consignee_code, quantity) VALUES (?, ?, 'LL-MUG', 2)`).run(
      storeId,
      productId,
    );

    const mug = {
      variantId: "gid://shopify/ProductVariant/price-mug",
      sku: "LL-MUG",
      title: "Flax Mug",
      variantTitle: null,
      displayName: "Flax Mug",
      productType: "Mug",
      productStatus: "ACTIVE",
      description: null,
      onHand: 2,
    };

    applyShopifyFeed({
      locations: [
        {
          locationId: "gid://shopify/Location/love",
          locationName: "Love Local",
          items: [{ ...mug, price: 24 }],
        },
      ],
      orders: [
        {
          id: "gid://shopify/LineItem/price-mug",
          orderName: "#40",
          createdAt: "2026-10-01T00:00:00.000Z",
          cancelled: false,
          locationName: "Love Local",
          quantity: 1,
          unitPrice: 18,
          product: {
            variantId: mug.variantId,
            sku: mug.sku,
            name: mug.title,
            productGroup: "Mug",
            productStatus: "ACTIVE",
            description: "",
            retailPrice: 18,
            imageUrl: null,
          },
        },
      ],
      transfers: [],
    });

    assert.equal(
      (db.prepare(`SELECT retail_price AS price FROM products WHERE id = ?`).get(productId) as { price: number }).price,
      24,
    );

    applyShopifyFeed({
      locations: [
        {
          locationId: "gid://shopify/Location/love",
          locationName: "Love Local",
          items: [{ ...mug, price: null }],
        },
      ],
      orders: [],
      transfers: [],
    });

    assert.equal(
      (db.prepare(`SELECT retail_price AS price FROM products WHERE id = ?`).get(productId) as { price: number }).price,
      24,
    );
  });
});
