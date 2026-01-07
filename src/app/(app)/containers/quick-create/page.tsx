'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CameraCapture } from '@/components/CameraCapture';
import { BatchItemReview, ReviewableItem } from '@/components/BatchItemReview';
import { Loader2, Package } from 'lucide-react';

type Step = 'photo' | 'info' | 'analyzing' | 'review';

/**
 * Quick Create Container Page
 *
 * PHASE 1: Photo-first batch container creation
 *
 * Workflow:
 * 1. Take photo of container contents
 * 2. Enter container details (name, type, location)
 * 3. AI analyzes photo → detects items
 * 4. User reviews/edits detected items
 * 5. Create container + all items in one operation
 *
 * PRD: "Take one photo of open container contents, create container + all items in single operation"
 */
export default function QuickCreateContainerPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('photo');

  // Photo data
  const [photoData, setPhotoData] = useState<string>('');

  // Container info
  const [containerName, setContainerName] = useState('');
  const [containerType, setContainerType] = useState('box');

  // Detected items
  const [detectedItems, setDetectedItems] = useState<ReviewableItem[]>([]);

  // Loading/error states
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string>('');

  const handlePhotoCapture = async (base64Data: string) => {
    setPhotoData(base64Data);
    setStep('info');
  };

  const handleAnalyze = async () => {
    if (!containerName.trim()) {
      setError('Please enter a container name');
      return;
    }

    setStep('analyzing');
    setError('');

    try {
      // Call Vision API to analyze container contents
      const response = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageData: photoData,
          mode: 'container',
          context: {
            containerType,
            containerName,
          },
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to analyze image');
      }

      const data = await response.json();
      const items = data.items || [];

      if (items.length === 0) {
        setError('No items detected in the photo. Please try a clearer photo or add items manually.');
        setStep('info');
        return;
      }

      setDetectedItems(items);
      setStep('review');

    } catch (err) {
      console.error('Analysis error:', err);
      setError('Failed to analyze image. Please try again.');
      setStep('info');
    }
  };

  const handleSaveItems = async (items: ReviewableItem[]) => {
    setIsCreating(true);
    setError('');

    try {
      const response = await fetch('/api/containers/batch-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          containerName,
          containerType,
          items, // User-reviewed items
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create container and items');
      }

      const data = await response.json();
      console.log('Created:', data);

      // Success! Navigate to container detail or list
      router.push('/containers');

    } catch (err) {
      console.error('Creation error:', err);
      setError('Failed to create container and items. Please try again.');
      setIsCreating(false);
    }
  };

  const handleCancel = () => {
    router.push('/containers');
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Package className="w-8 h-8 text-blue-600" />
            <h1 className="text-3xl font-bold text-gray-900">Quick Create Container</h1>
          </div>
          <p className="text-gray-600">
            Take a photo of your container contents and we'll detect all items
          </p>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-800 text-sm">{error}</p>
          </div>
        )}

        {/* Step 1: Photo Capture */}
        {step === 'photo' && (
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              Step 1: Take Photo
            </h2>
            <p className="text-gray-600 mb-6">
              Photograph the open container showing as many items as possible
            </p>

            <CameraCapture
              label="Photograph Container Contents"
              onCapture={handlePhotoCapture}
              onCancel={handleCancel}
            />
          </div>
        )}

        {/* Step 2: Container Info */}
        {step === 'info' && (
          <div className="bg-white rounded-lg shadow-sm p-6 space-y-6">
            <h2 className="text-xl font-semibold text-gray-900">
              Step 2: Container Details
            </h2>

            {/* Photo Preview */}
            <div className="rounded-lg overflow-hidden bg-gray-100">
              <img
                src={`data:image/jpeg;base64,${photoData}`}
                alt="Container"
                className="w-full h-auto max-h-64 object-contain"
              />
            </div>

            {/* Form */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Container Name *
                </label>
                <input
                  type="text"
                  value={containerName}
                  onChange={(e) => setContainerName(e.target.value)}
                  placeholder="e.g., Kitchen Box #1, Winter Clothes"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Container Type
                </label>
                <select
                  value={containerType}
                  onChange={(e) => setContainerType(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="box">Box</option>
                  <option value="bin">Bin</option>
                  <option value="tote">Tote</option>
                  <option value="suitcase">Suitcase</option>
                  <option value="crate">Crate</option>
                  <option value="bag">Bag</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => setStep('photo')}
                className="flex-1 px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
              >
                Back
              </button>

              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!containerName.trim()}
                className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Analyze Photo
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Analyzing */}
        {step === 'analyzing' && (
          <div className="bg-white rounded-lg shadow-sm p-12">
            <div className="text-center">
              <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                Analyzing Photo...
              </h2>
              <p className="text-gray-600">
                Our AI is identifying items in your container
              </p>
            </div>
          </div>
        )}

        {/* Step 4: Review Items */}
        {step === 'review' && (
          <div className="bg-white rounded-lg shadow-sm p-6">
            <BatchItemReview
              items={detectedItems}
              onSave={handleSaveItems}
              onCancel={handleCancel}
              containerName={containerName}
            />

            {isCreating && (
              <div className="mt-4 flex items-center justify-center gap-3 text-blue-600">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Creating container and items...</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
