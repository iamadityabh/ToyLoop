import "dotenv/config";
import { db } from "../lib/db";
const toys = [
  { slug:"electric-explorer", name:"Electric Explorer Ride-On", category:"Ride-ons", imageUrl:"/toys/ride-on.svg", minAge:3, maxAge:6, originalPrice:39900, deposit:8000, prices:[4900,8900,14900], description:"A miniature electric adventure car with a comfortable seat and realistic controls. Perfect for supervised outdoor adventures." },
  { slug:"master-builder", name:"Master Builder Brick Set", category:"Building sets", imageUrl:"/toys/bricks.svg", minAge:7, maxAge:12, originalPrice:29900, deposit:6000, prices:[3900,6900,11900], description:"A premium collection of colorful building bricks for imaginative engineering and creative construction." },
  { slug:"robobuddy", name:"RoboBuddy Coding Kit", category:"Robotics", imageUrl:"/toys/robot.svg", minAge:6, maxAge:10, originalPrice:24900, deposit:5000, prices:[3500,6400,10500], description:"An interactive robot that introduces children to coding, logic and problem solving through playful challenges." },
  { slug:"grand-dollhouse", name:"The Grand Dollhouse", category:"Dollhouses", imageUrl:"/toys/dollhouse.svg", minAge:3, maxAge:8, originalPrice:32900, deposit:6500, prices:[4200,7600,12900], description:"A beautifully detailed multi-room dollhouse with furniture and accessories for hours of storytelling." },
  { slug:"scientist-lab", name:"Little Scientist Lab", category:"Educational", imageUrl:"/toys/learning.svg", minAge:5, maxAge:9, originalPrice:17900, deposit:3500, prices:[2500,4500,7900], description:"A hands-on educational lab with safe, guided experiments to encourage curiosity and discovery." },
  { slug:"market-playset", name:"Little Market Playset", category:"Pretend play", imageUrl:"/toys/pretend.svg", minAge:3, maxAge:7, originalPrice:19900, deposit:4000, prices:[2800,4900,8500], description:"A charming pretend market with play groceries and a checkout counter for imaginative everyday adventures." }
];
async function main() {
  for (const {prices, ...toy} of toys) {
    const record = await db.toy.upsert({where:{slug:toy.slug}, create:toy, update:toy});
    for (const [i, durationDays] of [7,15,30].entries()) {
      await db.rentalPrice.upsert({
        where:{toyId_durationDays:{toyId:record.id,durationDays}},
        create:{toyId:record.id,durationDays,price:prices[i]}, update:{}
      });
    }
  }
  console.log("Seeded six ToyLoop toys.");
}
main().finally(() => db.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
