import { describe, expect, it } from 'vitest';
import {
  collectPestDetections,
  decodePestDetections,
  getModelTypeForCrop,
  parseKaggleDiseaseLabel,
  parseModelLabel,
} from './plantDiseaseModel';

describe('parseModelLabel', () => {
  it('parses crop and disease from the model label formats', () => {
    expect(parseModelLabel('Tomato_Leaf_Mold')).toEqual({ crop: 'Tomato', disease: 'Leaf Mold' });
    expect(parseModelLabel('Pepper__bell___Bacterial_spot')).toEqual({ crop: 'Bell pepper', disease: 'Bacterial spot' });
    expect(parseModelLabel('Potato___healthy')).toEqual({ crop: 'Potato', disease: 'healthy' });
  });
});

describe('Kaggle model routing', () => {
  it('routes paddy and rice to their crop-condition classifier', () => {
    expect(getModelTypeForCrop('Paddy')).toBe('rice');
    expect(getModelTypeForCrop('Rice')).toBe('rice');
    expect(getModelTypeForCrop('Tomato')).toBe('kaggle');
    expect(getModelTypeForCrop('Cashew')).toBe('kaggle');
    expect(getModelTypeForCrop('Cassava')).toBe('kaggle');
    expect(getModelTypeForCrop('Maize')).toBe('kaggle');
    expect(getModelTypeForCrop('Potato')).toBe('plantvillage');
    expect(getModelTypeForCrop('Unknown crop')).toBeNull();
  });

  it('extracts crop and condition from the Kaggle class folder label', () => {
    expect(parseKaggleDiseaseLabel('Cassava brown spot')).toEqual({ crop: 'Cassava', disease: 'Brown Spot' });
    expect(parseKaggleDiseaseLabel('Tomato healthy')).toEqual({ crop: 'Tomato', disease: 'Healthy' });
    expect(parseKaggleDiseaseLabel('Maize grasshoper')).toEqual({ crop: 'Maize', disease: 'Grasshopper' });
    expect(parseKaggleDiseaseLabel('Rice blast')).toEqual({ crop: 'Rice', disease: 'Blast' });
    expect(parseKaggleDiseaseLabel('Rice brown spot')).toEqual({ crop: 'Rice', disease: 'Brown Spot' });
  });
});

describe('pest detector output decoding', () => {
  it('keeps detector failures distinct from a successful empty detection result', async () => {
    await expect(collectPestDetections(Promise.resolve([]))).resolves.toEqual({ pestDetections: [] });
    await expect(collectPestDetections(Promise.reject(new Error('Model unavailable')))).resolves.toEqual({
      pestDetections: [],
      pestDetectionError: 'Model unavailable',
    });
  });

  it('maps YOLO boxes back to the source image and ignores below-threshold rows', () => {
    const detections = decodePestDetections(
      [1, 2, 6],
      new Float32Array([10, 20, 110, 70, 0.8, 2, 0, 0, 0, 0, 0.1, 1]),
      ['Ants', 'Bees', 'Beetles'],
      { scale: 1, offsetX: 0, offsetY: 0, sourceWidth: 200, sourceHeight: 100 },
    );

    expect(detections).toHaveLength(1);
    expect(detections[0]).toMatchObject({
      label: 'Beetles',
      bbox: { x: 0.05, y: 0.2, width: 0.5, height: 0.5 },
    });
    expect(detections[0].confidence).toBeCloseTo(0.8, 6);
  });

  it('rejects output layouts that do not match the exported NMS model', () => {
    expect(() => decodePestDetections(
      [1, 6, 2],
      new Float32Array(12),
      ['Ants'],
      { scale: 1, offsetX: 0, offsetY: 0, sourceWidth: 10, sourceHeight: 10 },
    )).toThrow('Expected [1, detections, 6]');
  });

  it('rejects truncated output data instead of returning partial detections', () => {
    expect(() => decodePestDetections(
      [1, 2, 6],
      new Float32Array(6),
      ['Ants'],
      { scale: 1, offsetX: 0, offsetY: 0, sourceWidth: 10, sourceHeight: 10 },
    )).toThrow('Unexpected pest detector output size');
  });
});
