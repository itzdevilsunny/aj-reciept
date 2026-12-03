import { query } from '../src/lib/db';

async function cleanDatabase() {
  console.log('Inspecting current database rows...');
  const customers = await query('SELECT count(*) as c FROM customers');
  const receipts = await query('SELECT count(*) as c FROM receipts');
  const items = await query('SELECT count(*) as c FROM receipt_items');
  const adjustments = await query('SELECT count(*) as c FROM receipt_adjustments');
  const payments = await query('SELECT count(*) as c FROM payments');
  const ledger = await query('SELECT count(*) as c FROM customer_ledger');
  const shops = await query('SELECT count(*) as c FROM shops');
  const rates = await query('SELECT count(*) as c FROM bullion_rates');

  console.log({
    customers: customers.rows[0]?.c,
    receipts: receipts.rows[0]?.c,
    items: items.rows[0]?.c,
    adjustments: adjustments.rows[0]?.c,
    payments: payments.rows[0]?.c,
    ledger: ledger.rows[0]?.c,
    shops: shops.rows[0]?.c,
    rates: rates.rows[0]?.c,
  });

  console.log('Purging test records (preserving shops, bullion_rates, and admin auth)...');
  await query('DELETE FROM customer_ledger');
  await query('DELETE FROM dues_payments');
  await query('DELETE FROM payments');
  await query('DELETE FROM receipt_adjustments');
  await query('DELETE FROM receipt_items');
  await query('DELETE FROM receipts');
  await query('DELETE FROM customers');

  console.log('Database cleanly reset to initial zero-state.');
}

cleanDatabase()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
