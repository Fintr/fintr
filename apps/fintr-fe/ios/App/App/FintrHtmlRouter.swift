import Capacitor
import Foundation

/// Serves Next static-export HTML for extensionless routes.
/// Capacitor's default router always returns `index.html`, and native builds
/// copy `auth.html` over that file, so `/admin` would boot login.
struct FintrHtmlRouter: Router {
    var basePath: String = ""

    func route(for path: String) -> String {
        let pathname = Self.normalizedPathname(path)
        let relativePath = pathname.hasPrefix("/") ? pathname : "/\(pathname)"
        let pathUrl = URL(fileURLWithPath: relativePath)

        if pathUrl.pathExtension.isEmpty {
            if relativePath == "/" {
                return basePath + "/index.html"
            }

            let htmlPath = basePath + relativePath + ".html"
            if FileManager.default.fileExists(atPath: htmlPath) {
                return htmlPath
            }

            let directoryIndexPath = basePath + relativePath + "/index.html"
            if FileManager.default.fileExists(atPath: directoryIndexPath) {
                return directoryIndexPath
            }

            return basePath + "/index.html"
        }

        return basePath + relativePath
    }

    private static func normalizedPathname(_ path: String) -> String {
        let withoutQuery = path.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
            .first
            .map(String.init) ?? path
        let withoutHash = withoutQuery.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false)
            .first
            .map(String.init) ?? withoutQuery

        if withoutHash.isEmpty {
            return "/"
        }

        if withoutHash.count > 1 && withoutHash.hasSuffix("/") {
            return String(withoutHash.dropLast())
        }

        return withoutHash
    }
}
