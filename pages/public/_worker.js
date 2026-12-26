// Gives the game its own address. Everything, live connections included, is handed to the hamza-wars Worker.
export default { fetch: (request, env) => env.GAME.fetch(request) };
