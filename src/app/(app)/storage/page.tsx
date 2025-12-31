import Link from 'next/link';

export default function StoragePage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Storage Units & Boxes</h1>
          <p className="mt-2 text-gray-600">Manage your storage units and boxes</p>
        </div>
        <Link
          href="/storage/new"
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
        >
          + Add Storage Unit
        </Link>
      </div>

      <div className="bg-white shadow rounded-lg p-12 text-center">
        <span className="text-6xl mb-4 block">🗄️</span>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          Storage Management Coming Soon
        </h3>
        <p className="text-gray-500 mb-6">
          This feature will help you organize items in storage
        </p>
        <div className="space-y-2 text-sm text-gray-600">
          <p>✓ Create storage units and boxes</p>
          <p>✓ Label and track box contents</p>
          <p>✓ Know exactly what's in storage</p>
        </div>
      </div>
    </div>
  );
}
