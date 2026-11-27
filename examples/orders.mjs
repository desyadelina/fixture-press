const orders = Array.from({ length: 60 }, (_, index) => ({
  id: 'order-example-' + (index + 1),
  status: index === 26 ? 'refunded' : 'paid',
  customer: { email: 'buyer-' + (index + 1) + '@example.test' },
  lines: [
    { sku: 'mug-blue', quantity: 1 },
    { sku: 'mug-green', quantity: 2 },
  ],
}));

orders.push({
  id: 'order-example-61',
  status: 'failed',
  customer: { email: 'buyer-61@example.test' },
  lines: [],
  error: { code: 'payment_declined' },
});

process.stdout.write(JSON.stringify({ orders }) + '\n');
