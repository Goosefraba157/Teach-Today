// Read only the four selected pages from a supplied local Reader. Pipe directly to pack.mjs.
import PDFKit
let doc=PDFDocument(url:URL(fileURLWithPath:CommandLine.arguments[1]))!
let titles=["The Cat Got the Hat","A Cut Lip","Pam and the Jam","A Win for Nick’s Fans"]
var prompts:[[String:Any]]=[
 ["word":"hat","parts":"h · a · t","meaning":"Something worn on your head.","ask":"Where did the cat hide the hat?","options":["In a bag","Under a bed","By the door"],"answer":0,"retell":"Where did Tim look? How did his feelings change?"],
 ["word":"lip","parts":"l · i · p","meaning":"An edge of your mouth.","ask":"What did Bill fall from?","options":["A wall","A log","A bike"],"answer":1,"retell":"Picture the path. What happened to Bill? How did Dad help?"],
 ["word":"jam","parts":"j · a · m","meaning":"A sweet spread made from fruit.","ask":"How did Pam get to the big shop?","options":["In a car","By bus","On a bike"],"answer":1,"retell":"Where did Pam go first? Why did she keep looking?"],
 ["word":"fans","parts":"fan + s","meaning":"People cheering for someone.","ask":"What did Nick do after missing a ball?","options":["He sat down","He went home","He hit the next one"],"answer":2,"retell":"Picture the teams before Nick’s turn. What changed?"]
]
for (i,page) in [2,14,23,27].enumerated(){
 let raw=doc.page(at:page-1)!.string!
 precondition(raw.contains("SUBSTEP 1.\(i+3) AB"))
 let lines=raw.components(separatedBy:"\n")
 precondition(lines[1]==titles[i])
 let body=lines.dropFirst(2).prefix{ !$0.hasPrefix("SUBSTEP") && !$0.hasPrefix("WRS STUDENT") }
 prompts[i]["local"]=body.joined(separator:" ")
}
FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject:prompts))
