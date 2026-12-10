import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatKafkaExtras } from '../../src/kafka/consumer.ts';

test('formatKafkaExtras remove groupId, memberId e campos já tratados', () => {
  const text = formatKafkaExtras({
    message: 'm',
    timestamp: 't',
    logger: 'l',
    stack: 's',
    groupId: 'segredo-grupo',
    memberId: 'segredo-membro',
    broker: 'b:9093',
    retryCount: 2,
  });
  assert.equal(text, '{"broker":"b:9093","retryCount":2}');
  assert.ok(!text.includes('segredo'));
});

test('formatKafkaExtras devolve vazio sem extras', () => {
  assert.equal(formatKafkaExtras({ message: 'm', groupId: 'g' }), '');
});
