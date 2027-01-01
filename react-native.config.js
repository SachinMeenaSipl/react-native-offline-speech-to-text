// Android only: the engine is built for 64-bit ARM Android. On iOS the module is absent and isSupported() is false.
module.exports = {
  dependency: {
    platforms: {
      ios: null,
    },
  },
};
