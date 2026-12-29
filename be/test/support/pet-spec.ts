/** Uses `$ref` everywhere, like most real specs. */
export const petSpec = {
  openapi: '3.0.0',
  info: { title: 'Pets', version: '1.0.0' },
  paths: {
    '/pets': {
      get: {
        responses: {
          200: json({ type: 'array', items: { $ref: '#/components/schemas/Pet' } }),
        },
      },
      post: {
        requestBody: { required: true, ...json({ $ref: '#/components/schemas/NewPet' }) },
        responses: {
          409: { $ref: '#/components/responses/Conflict' },
          201: json({ $ref: '#/components/schemas/Pet' }),
        },
      },
    },
    '/pets/{petId}': {
      get: {
        responses: {
          200: json({ $ref: '#/components/schemas/Pet' }),
          404: json({
            type: 'object',
            properties: { message: { type: 'string', example: 'No such pet' } },
          }),
        },
      },
    },
  },
  components: {
    responses: {
      Conflict: json({
        type: 'object',
        properties: { message: { type: 'string', example: 'Name is taken' } },
      }),
    },
    schemas: {
      NewPet: {
        type: 'object',
        required: ['name', 'age'],
        properties: {
          name: { type: 'string' },
          age: { type: 'integer', minimum: 0 },
          contact: { type: 'string', format: 'email' },
          status: { type: 'string', enum: ['available', 'sold'] },
        },
      },
      Pet: {
        allOf: [
          { $ref: '#/components/schemas/NewPet' },
          {
            type: 'object',
            required: ['id'],
            properties: {
              id: { type: 'integer', readOnly: true },
              // A schema that refers to itself.
              parent: { $ref: '#/components/schemas/Pet' },
            },
          },
        ],
      },
    },
  },
};

function json(schema: object) {
  return { description: '', content: { 'application/json': { schema } } };
}
