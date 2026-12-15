const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = {
    // the output bundle won't be optimized for production but suitable for development
    mode: 'production',
    // the app entry point is /src/index.js
    entry: path.resolve(__dirname, 'src', 'index.js'),
    output: {
        // the output of the webpack build will be in /dist directory
        path: path.resolve(__dirname, 'dist'),
        // file names carry a content hash, so browsers can cache them for a long
        // time and still pick up a new version as soon as the code changes
        filename: '[name].[contenthash:8].js',
        chunkFilename: '[name].[contenthash:8].chunk.js',
        // remove files from previous builds so dist only holds the current build
        clean: true
    },
    optimization: {
        // put shared libraries (react, jquery, datatables, ...) in their own files:
        // they are downloaded once and reused by every page
        splitChunks: {
            chunks: 'all'
        },
        // keep webpack's small runtime separate so library files keep the same
        // hash (and stay cached) when only page code changes
        runtimeChunk: 'single'
    },
    module: {
        rules: [

            {
                // for any file with a suffix of js or jsx
                test: /\.jsx?$/,
                // ignore transpiling JavaScript from node_modules as it should be that state
                exclude: /node_modules/,
                // use the babel-loader for transpiling JavaScript to a suitable format
                loader: 'babel-loader',
                options: {
                    // attach the presets to the loader (most projects use .babelrc file instead)
                    presets: ["@babel/preset-env", "@babel/preset-react"]
                }
            },
            {
                test: /\.css$/,
                // the order of `use` is important!
                use: [{loader: 'style-loader'}, {loader: 'css-loader'}],
                //use: [{loader: 'css-loader'}],
            },
            {
                test: /\.(png|jpe?g|gif)$/i,
                // the order of `use` is important!
                use: [
                    {
                        loader: 'file-loader',
                    },
                ],
                //use: [{loader: 'css-loader'}],
            }


        ]
    },
    devServer: {
        historyApiFallback: true,
        host: '0.0.0.0',        // listen on the network, not just localhost
        port: 8080,
        allowedHosts: 'all',    // accept requests addressed to the LAN IP
        open: false,
    },
    // add a custom index.html as the template
    plugins: [new HtmlWebpackPlugin(
                {template: path.resolve(__dirname, 'public', 'index.html')},
                {html2canvas: 'html2canvas'}
        )]
};
