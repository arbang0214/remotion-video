// 인물 분리(누끼) 마스크 — macOS Vision 의 인물 분리로 프레임마다 흑백 마스크 PNG 를 만든다.
//   swiftc -O scripts/person_mask.swift -o <tmp>/person_mask && <tmp>/person_mask <프레임 폴더> <마스크 폴더>
// 프레임 폴더의 *.png 마다 같은 이름·같은 크기의 마스크(흰색 = 사람)를 쓴다.
import AppKit
import CoreImage
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count == 3 else {
    FileHandle.standardError.write("usage: person_mask <in_dir> <out_dir>\n".data(using: .utf8)!)
    exit(2)
}
let inDir = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])
try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
let files = try FileManager.default.contentsOfDirectory(at: inDir, includingPropertiesForKeys: nil)
    .filter { $0.pathExtension == "png" }
    .sorted { $0.lastPathComponent < $1.lastPathComponent }
let ctx = CIContext()
let gray = CGColorSpaceCreateDeviceGray()
let request = VNGeneratePersonSegmentationRequest()
request.qualityLevel = .accurate
request.outputPixelFormat = kCVPixelFormatType_OneComponent8

for (i, url) in files.enumerated() {
    autoreleasepool {
        guard let src = CIImage(contentsOf: url) else { return }
        let handler = VNImageRequestHandler(ciImage: src, options: [:])
        do {
            try handler.perform([request])
        } catch {
            FileHandle.standardError.write("실패 \(url.lastPathComponent): \(error)\n".data(using: .utf8)!)
            exit(1)
        }
        guard let buf = request.results?.first?.pixelBuffer else { return }
        var mask = CIImage(cvPixelBuffer: buf)
        let sx = src.extent.width / mask.extent.width
        let sy = src.extent.height / mask.extent.height
        mask = mask.transformed(by: CGAffineTransform(scaleX: sx, y: sy))
        let out = outDir.appendingPathComponent(url.lastPathComponent)
        try? ctx.writePNGRepresentation(of: mask, to: out, format: .L8, colorSpace: gray)
    }
    if (i + 1) % 200 == 0 { print("\(i + 1)/\(files.count)") }
}
print("마스크 \(files.count)장 → \(outDir.path)")
