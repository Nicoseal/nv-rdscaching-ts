import { mysqlTable, int, varchar, decimal, datetime } from "drizzle-orm/mysql-core";

export const orders = mysqlTable("orders", {
  id: int("id").primaryKey(),
  storeId: varchar("store_id", { length: 20 }).notNull(),
  createdAt: datetime("created_at").notNull(),
  total: decimal("total", { precision: 10, scale: 2 }).notNull(),
});

export const orderItems = mysqlTable("order_items", {
  id: int("id").primaryKey(),
  orderId: int("order_id").notNull(),
  productId: varchar("product_id", { length: 10 }).notNull(),
  quantity: int("quantity").notNull(),
  unitPrice: decimal("unit_price", { precision: 10, scale: 2 }).notNull(),
});

export const shipping = mysqlTable("shipping", {
  id: int("id").primaryKey(),
  orderId: int("order_id").notNull(),
  carrier: varchar("carrier", { length: 10 }).notNull(),
  trackingNumber: varchar("tracking_number", { length: 40 }).notNull(),
  status: varchar("status", { length: 20 }).notNull(),
});
