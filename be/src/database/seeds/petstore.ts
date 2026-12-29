const json = (schema: object) => ({ content: { 'application/json': { schema } } });
const pet = { $ref: '#/components/schemas/Pet' };
const notFound = { $ref: '#/components/responses/NotFound' };

/** The spec of the demo project. */
export const petstore = {
  openapi: '3.0.3',
  info: { title: 'Petstore', version: '1.0.0' },
  paths: {
    '/pets': {
      get: {
        summary: 'List pets',
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: { $ref: '#/components/schemas/PetStatus' },
          },
        ],
        responses: {
          200: { description: 'All pets', ...json({ type: 'array', items: pet }) },
        },
      },
      post: {
        summary: 'Add a pet',
        requestBody: { required: true, ...json(pet) },
        responses: {
          201: { description: 'The new pet', ...json(pet) },
          409: {
            description: 'The name is taken',
            ...json({ $ref: '#/components/schemas/Error' }),
          },
        },
      },
    },
    '/pets/{petId}': {
      parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'integer' } }],
      get: {
        summary: 'Get one pet',
        responses: { 200: { description: 'The pet', ...json(pet) }, 404: notFound },
      },
      delete: {
        summary: 'Remove a pet',
        responses: { 204: { description: 'Removed' }, 404: notFound },
      },
    },
  },
  components: {
    responses: {
      NotFound: {
        description: 'There is no such pet',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' },
            example: { message: 'There is no such pet' },
          },
        },
      },
    },
    schemas: {
      PetStatus: { type: 'string', enum: ['available', 'adopted'] },
      Pet: {
        type: 'object',
        required: ['id', 'name', 'age'],
        properties: {
          id: { type: 'integer', readOnly: true, example: 1 },
          name: { type: 'string', minLength: 1, example: 'Milo' },
          age: { type: 'integer', minimum: 0, example: 3 },
          status: { $ref: '#/components/schemas/PetStatus' },
          ownerEmail: {
            type: 'string',
            format: 'email',
            nullable: true,
            example: 'an@example.com',
          },
        },
      },
      Error: {
        type: 'object',
        required: ['message'],
        properties: { message: { type: 'string', example: 'This name is taken' } },
      },
    },
  },
};
